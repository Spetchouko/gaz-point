import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { paymentTransaction, vendorSubscription, user } from "@/db/schema"
import { and, desc, eq, like, ne } from "drizzle-orm"
import { createNotification, buildNotificationLink } from "@/lib/notifications"
import { validatePaymentCheckoutUrl } from "@/lib/payment-checkout"

/**
 * Domaine « abonnement vendeur » GazPoints (paiement manuel uniquement).
 *
 * L'activation d'abonnement manuel est gérée par l'administrateur via
 * approveManualSubscriptionRequest dans lib/manual-subscription.ts.
 * Ce module fournit les fonctions utilitaires pour l'historique et la recherche de transactions.
 */

export const VENDOR_SUBSCRIPTION_AMOUNT = 5000
export const VENDOR_SUBSCRIPTION_CURRENCY = "XAF"
export const VENDOR_SUBSCRIPTION_DURATION_DAYS = 30
export const SUBSCRIPTION_TRANSACTION_TYPE = "vendor_subscription"

export const PENDING_TRANSACTION_REUSE_MS = 30 * 60 * 1000

/** Montant fixe de l'abonnement vendeur (5 000 FCFA). */
export function getVendorSubscriptionAmount(): number {
  return VENDOR_SUBSCRIPTION_AMOUNT
}

const DAY_MS = 24 * 60 * 60 * 1000

type TransactionRow = typeof paymentTransaction.$inferSelect

interface SubscriptionTransactionMetadata {
  internal_reference?: string
  vendor_id?: string
  type?: string
  environment?: string
}

function parseTransactionMetadata(raw: string | null): SubscriptionTransactionMetadata {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as SubscriptionTransactionMetadata
    }
  } catch {
    // Métadonnées illisibles : traitées comme absentes.
  }
  return {}
}

/**
 * Localise une transaction par ses identifiants possibles, dans l'ordre :
 * 1. référence interne GazPoints (`geniuspayReference`, indexée et unique) ;
 * 2. référence stockée dans les métadonnées (repli, LIKE encadré).
 *
 * `vendorId` restreint la recherche au vendeur authentifié (contrôle d'accès).
 */
export async function findPaymentTransaction(
  identifiers: Array<string | null | undefined>,
  options?: { vendorId?: string }
): Promise<TransactionRow | null> {
  const candidates = [
    ...new Set(
      identifiers
        .map((value) => (typeof value === "string" ? value.trim() : ""))
        .filter((value) => value.length > 0)
    ),
  ]
  if (candidates.length === 0) return null

  for (const identifier of candidates) {
    const conditions = [eq(paymentTransaction.geniuspayReference, identifier)]
    if (options?.vendorId) {
      conditions.push(eq(paymentTransaction.vendorId, options.vendorId))
    }
    const [row] = await db
      .select()
      .from(paymentTransaction)
      .where(and(...conditions))
      .limit(1)
    if (row) return row
  }

  // Repli : l'identifiant est peut-être la référence externe (payload du
  // webhook). On la cherche dans les métadonnées, en restreignant aux
  // caractères sûrs pour éviter tout joker ou injection.
  for (const identifier of candidates) {
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(identifier)) continue
    const conditions = [like(paymentTransaction.metadata, `%"${identifier}"%`)]
    if (options?.vendorId) {
      conditions.push(eq(paymentTransaction.vendorId, options.vendorId))
    }
    const [row] = await db
      .select()
      .from(paymentTransaction)
      .where(and(...conditions))
      .orderBy(desc(paymentTransaction.createdAt))
      .limit(1)
    if (row) return row
  }

  return null
}

export interface VendorSubscriptionPaymentInitiation {
  /** URL de la page de paiement (pour compatibilité, renvoie null car manuel uniquement). */
  checkoutUrl: string | null
  /** Référence interne GazPoints. */
  reference: string
  /** Environnement (toujours "manual" pour le paiement manuel). */
  environment: "manual"
}

/**
 * Crée une entrée de transaction pour un paiement manuel.
 * Pas de redirection externe : le vendeur fait un dépôt manuel.
 */
export async function initiateVendorSubscriptionPayment(params: {
  vendorId: string
  vendorEmail: string
  vendorName: string
  vendorPhone: string | null
}): Promise<VendorSubscriptionPaymentInitiation> {
  const reference = randomUUID()

  return {
    checkoutUrl: null,
    reference,
    environment: "manual",
  }
}

export type PaymentReconciliationOutcome =
  | "confirmed"
  | "pending"
  | "failed"
  | "not_found"
  | "mismatch"
  | "error"

export interface PaymentReconciliationResult {
  outcome: PaymentReconciliationOutcome
  reference?: string
  subscriptionPeriodEnd?: string | null
}

async function markTransactionCompleted(reference: string): Promise<boolean> {
  const now = new Date()
  const updated = await db
    .update(paymentTransaction)
    .set({
      status: "completed",
      completedAt: now,
      webhookReceivedAt: now,
      webhookVerified: true,
      updatedAt: now,
    })
    .where(
      and(
        eq(paymentTransaction.geniuspayReference, reference),
        ne(paymentTransaction.status, "completed")
      )
    )
    .returning({ id: paymentTransaction.id })
  return updated.length > 0
}

async function markTransactionFailed(reference: string): Promise<void> {
  const now = new Date()
  await db
    .update(paymentTransaction)
    .set({
      status: "failed",
      webhookReceivedAt: now,
      webhookVerified: true,
      updatedAt: now,
    })
    .where(
      and(
        eq(paymentTransaction.geniuspayReference, reference),
        ne(paymentTransaction.status, "completed"),
        ne(paymentTransaction.status, "failed")
      )
    )
}

async function activateVendorSubscriptionIfNeeded(
  transaction: TransactionRow
): Promise<string | null> {
  const vendorId = transaction.vendorId
  const internalReference = transaction.geniuspayReference
  const confirmedAt = transaction.completedAt ? new Date(transaction.completedAt) : new Date()

  const [existing] = await db
    .select()
    .from(vendorSubscription)
    .where(eq(vendorSubscription.vendorId, vendorId))
    .limit(1)

  if (!existing) {
    const periodEnd = new Date(confirmedAt.getTime() + VENDOR_SUBSCRIPTION_DURATION_DAYS * DAY_MS)
    try {
      await db.insert(vendorSubscription).values({
        id: randomUUID(),
        vendorId,
        status: "active",
        currentPeriodStart: confirmedAt,
        currentPeriodEnd: periodEnd,
        lastPaymentAt: confirmedAt,
        lastPaymentReference: internalReference,
        amount: transaction.amount,
        currency: transaction.currency,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      return periodEnd.toISOString()
    } catch {
      const [retried] = await db
        .select()
        .from(vendorSubscription)
        .where(eq(vendorSubscription.vendorId, vendorId))
        .limit(1)
      if (!retried) return null
      return applyActivation(retried, internalReference, confirmedAt)
    }
  }

  return applyActivation(existing, internalReference, confirmedAt)
}

async function applyActivation(
  existing: typeof vendorSubscription.$inferSelect,
  internalReference: string,
  confirmedAt: Date
): Promise<string | null> {
  if (existing.lastPaymentReference === internalReference) {
    return existing.currentPeriodEnd ? new Date(existing.currentPeriodEnd).toISOString() : null
  }

  const currentEnd = existing.currentPeriodEnd ? new Date(existing.currentPeriodEnd) : null
  const stillActive =
    existing.status === "active" && currentEnd !== null && currentEnd.getTime() > confirmedAt.getTime()

  const periodStart =
    stillActive && existing.currentPeriodStart
      ? new Date(existing.currentPeriodStart)
      : confirmedAt
  const periodEnd = stillActive && currentEnd
    ? new Date(currentEnd.getTime() + VENDOR_SUBSCRIPTION_DURATION_DAYS * DAY_MS)
    : new Date(confirmedAt.getTime() + VENDOR_SUBSCRIPTION_DURATION_DAYS * DAY_MS)

  const isRenewal = existing.status === "active" && currentEnd !== null && currentEnd.getTime() > confirmedAt.getTime()

  await db
    .update(vendorSubscription)
    .set({
      status: "active",
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      lastPaymentAt: confirmedAt,
      lastPaymentReference: internalReference,
      updatedAt: new Date(),
    })
    .where(eq(vendorSubscription.vendorId, existing.vendorId))

  try {
    await createNotification({
      userId: existing.vendorId,
      type: "system",
      title: isRenewal ? "Abonnement renouvelé" : "Abonnement activé",
      message: isRenewal
        ? `Votre abonnement a été renouvelé pour 30 jours. Nouvelle échéance : ${periodEnd.toLocaleDateString("fr-FR")}.`
        : `Votre abonnement a été activé avec succès. Valide jusqu'au ${periodEnd.toLocaleDateString("fr-FR")}.`,
      link: buildNotificationLink("admin", existing.vendorId, "profil"),
    })
  } catch {
    // Ignorer les erreurs de notification
  }

  return periodEnd.toISOString()
}

/**
 * Vérifie une transaction de paiement manuel.
 * Pour le paiement manuel, la vérification se fait par l'administrateur via
 * approveManualSubscriptionRequest. Cette fonction est conservée pour la
 * compatibilité avec l'historique des transactions.
 */
export async function reconcileVendorSubscriptionPayment(
  reference: string,
  options?: { vendorId?: string }
): Promise<PaymentReconciliationResult> {
  const identifier = (reference ?? "").trim()
  if (!identifier) {
    return { outcome: "not_found" }
  }

  const transaction = await findPaymentTransaction([identifier], { vendorId: options?.vendorId })
  if (!transaction) {
    return { outcome: "not_found" }
  }

  // Pour les transactions manuelles, le statut "completed" signifie que l'admin a validé
  if (transaction.status === "completed") {
    const periodEnd = await activateVendorSubscriptionIfNeeded(transaction)
    return {
      outcome: "confirmed",
      reference: transaction.geniuspayReference,
      subscriptionPeriodEnd: periodEnd ?? null,
    }
  }

  if (transaction.status === "failed") {
    return { outcome: "failed", reference: transaction.geniuspayReference }
  }

  // En attente de validation admin
  return { outcome: "pending", reference: transaction.geniuspayReference }
}

/** Valide l'URL de checkout (pour compatibilité, renvoie toujours null en manuel). */
export function sanitizeCheckoutUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  try {
    return validatePaymentCheckoutUrl(value)
  } catch {
    return null
  }
}