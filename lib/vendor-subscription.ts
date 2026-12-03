import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { paymentTransaction, vendorSubscription } from "@/db/schema"
import { and, desc, eq, like, ne } from "drizzle-orm"
import {
  createCampayPaymentLink,
  getCampayEnvironment,
  getCampayPaymentStatus,
  sanitizeCheckoutUrl,
  type CampayEnvironment,
  type CampayTransactionStatus,
} from "@/lib/campay"

/**
 * Domaine « abonnement vendeur » GazPoints.
 *
 * Toute activation d'abonnement passe obligatoirement par une vérification
 * auprès de l'API CamPay (source de vérité) : ni la redirection navigateur ni
 * le seul payload du webhook ne suffisent. L'activation est idempotente — un
 * double webhook ou un double retour navigateur ne prolongent jamais deux fois
 * la même période.
 */

/** Montant de l'abonnement vendeur (FCFA / XAF). */
export const VENDOR_SUBSCRIPTION_AMOUNT = 5000
/** Devise de l'abonnement vendeur. */
export const VENDOR_SUBSCRIPTION_CURRENCY = "XAF"
/** Durée d'un abonnement payé, en jours. */
export const VENDOR_SUBSCRIPTION_DURATION_DAYS = 30
/** Type de transaction utilisé dans les métadonnées. */
export const SUBSCRIPTION_TRANSACTION_TYPE = "vendor_subscription"

/**
 * Fenêtre pendant laquelle un lien de paiement en attente est réutilisé :
 * évite de créer deux transactions si le vendeur reclique rapidement.
 */
export const PENDING_TRANSACTION_REUSE_MS = 30 * 60 * 1000

const DAY_MS = 24 * 60 * 60 * 1000

type TransactionRow = typeof paymentTransaction.$inferSelect

/** Métadonnées stockées en JSON dans `paymentTransaction.metadata`. */
interface SubscriptionTransactionMetadata {
  internal_reference?: string
  campay_reference?: string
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

/** Normalise un environnement stocké ("demo", "production"…) en demo|live. */
function normalizeEnvironment(value: string | null | undefined): CampayEnvironment | null {
  const normalized = (value ?? "").trim().toUpperCase()
  if (["DEMO", "DEV", "SANDBOX", "TEST"].includes(normalized)) return "demo"
  if (["LIVE", "PROD", "PRODUCTION"].includes(normalized)) return "live"
  return null
}

/**
 * Localise une transaction par ses identifiants possibles, dans l'ordre :
 * 1. référence interne GazPoints (`geniuspayReference`, indexée et unique) ;
 * 2. référence CamPay stockée dans les métadonnées (repli, LIKE encadré).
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

  // Repli : l'identifiant est peut-être la référence CamPay (payload du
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
  /** URL de la page de paiement sécurisée CamPay (redirection client). */
  checkoutUrl: string
  /** Référence interne GazPoints (aussi `external_reference` transmis à CamPay). */
  reference: string
  /** Référence CamPay retournée à la création (vérification d'état). */
  campayReference: string
  /** Environnement dans lequel la transaction a été créée. */
  environment: CampayEnvironment
}

/**
 * Crée un paiement d'abonnement sur CamPay : le backend obtient un lien de
 * paiement hébergé par CamPay vers lequel le vendeur est redirigé. Aucune
 * validation n'est faite côté client.
 */
export async function initiateVendorSubscriptionPayment(params: {
  vendorId: string
  vendorEmail: string
  vendorName: string
  vendorPhone: string | null
}): Promise<VendorSubscriptionPaymentInitiation> {
  const environment = getCampayEnvironment()
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "")
  const reference = randomUUID()

  const successUrl = `${baseUrl}/paiement/succes?ref=${reference}`
  const failureUrl = `${baseUrl}/paiement/echec?ref=${reference}`

  const nameParts = params.vendorName.trim().split(/\s+/)
  const firstName = nameParts[0]
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined

  const paymentLink = await createCampayPaymentLink({
    amount: String(VENDOR_SUBSCRIPTION_AMOUNT),
    currency: VENDOR_SUBSCRIPTION_CURRENCY,
    description: `Abonnement vendeur GazPoints (${VENDOR_SUBSCRIPTION_DURATION_DAYS} jours) - ${params.vendorName}`,
    external_reference: reference,
    redirect_url: successUrl,
    failure_redirect_url: failureUrl,
    ...(firstName ? { first_name: firstName } : {}),
    ...(lastName ? { last_name: lastName } : {}),
    ...(params.vendorEmail ? { email: params.vendorEmail } : {}),
    payment_options: "MOMO",
  })

  const checkoutUrl = sanitizeCheckoutUrl(paymentLink.link)

  return {
    checkoutUrl,
    reference,
    campayReference: paymentLink.reference,
    environment,
  }
}

/** Résultat d'une réconciliation paiement ↔ abonnement. */
export type PaymentReconciliationOutcome =
  /** Paiement vérifié auprès de CamPay : abonnement activé. */
  | "confirmed"
  /** Toujours en attente côté CamPay (aucune activation). */
  | "pending"
  /** Échec ou annulation côté CamPay (aucune activation). */
  | "failed"
  | "not_found"
  /** Transaction non concordante (montant / devise / environnement / référence). */
  | "mismatch"
  /** Vérification CamPay impossible : confirmation refusée. */
  | "error"

export interface PaymentReconciliationResult {
  outcome: PaymentReconciliationOutcome
  /** Référence interne GazPoints de la transaction. */
  reference?: string
  /** Fin de période après activation (ISO), le cas échéant. */
  subscriptionPeriodEnd?: string | null
}

/**
 * Marque la transaction comme confirmée de façon atomique : seul un appelant
 * réussit la transition `!= completed → completed` (protège contre les
 * activations doubles en cas de webhook + retour navigateur simultanés).
 */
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

/** Passe la transaction en échec sans jamais rétrograder une transaction confirmée. */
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

/**
 * Active (ou prolonge) l'abonnement du vendeur pour 30 jours à compter de la
 * confirmation. Idempotent : le paiement déjà crédité
 * (`lastPaymentReference`) n'est jamais recompté.
 *
 * L'accès promotionnel (`vendor_promo_access`) n'est jamais touché ici : les
 * vendeurs en promo ne sont pas forcés de payer.
 */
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
        amount: VENDOR_SUBSCRIPTION_AMOUNT,
        currency: VENDOR_SUBSCRIPTION_CURRENCY,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      return periodEnd.toISOString()
    } catch {
      // Course avec une autre requête (contrainte unique vendor_id) : on
      // retombe sur la lecture/ mise à jour classique.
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
  // Ce paiement a déjà crédité l'abonnement : ne jamais prolonger deux fois.
  if (existing.lastPaymentReference === internalReference) {
    return existing.currentPeriodEnd ? new Date(existing.currentPeriodEnd).toISOString() : null
  }

  const currentEnd = existing.currentPeriodEnd ? new Date(existing.currentPeriodEnd) : null
  const stillActive =
    existing.status === "active" && currentEnd !== null && currentEnd.getTime() > confirmedAt.getTime()

  // Renouvellement : on prolonge la période en cours. Sinon : nouvelle
  // période de 30 jours à compter de la confirmation.
  const periodStart =
    stillActive && existing.currentPeriodStart
      ? new Date(existing.currentPeriodStart)
      : confirmedAt
  const periodEnd = stillActive && currentEnd
    ? new Date(currentEnd.getTime() + VENDOR_SUBSCRIPTION_DURATION_DAYS * DAY_MS)
    : new Date(confirmedAt.getTime() + VENDOR_SUBSCRIPTION_DURATION_DAYS * DAY_MS)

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

  return periodEnd.toISOString()
}

/**
 * Vérifie une transaction auprès de CamPay puis, uniquement si le paiement est
 * confirmé par CamPay (statut SUCCESSFUL, montant, devise et environnement
 * concordants), crédite l'abonnement de 30 jours de façon idempotente.
 *
 * Utilisée par le webhook CamPay ET par le retour navigateur : dans les deux
 * cas, c'est l'API CamPay qui fait foi, jamais le navigateur.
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

  const internalReference = transaction.geniuspayReference
  const metadata = parseTransactionMetadata(transaction.metadata)

  // Jamais de confirmation croisée entre DEMO et LIVE.
  const transactionEnvironment = normalizeEnvironment(transaction.environment)
  const currentEnvironment = getCampayEnvironment()
  if (transactionEnvironment && transactionEnvironment !== currentEnvironment) {
    console.warn(
      `[vendor-subscription] Environnement différent (transaction=${transactionEnvironment}, actif=${currentEnvironment}) : confirmation refusée pour ${internalReference}`
    )
    return { outcome: "mismatch", reference: internalReference }
  }

  // Déjà confirmée : idempotent. On s'assure simplement que l'abonnement est
  // bien crédité (le garde-fou lastPaymentReference évite tout double crédit).
  if (transaction.status === "completed") {
    const periodEnd = await activateVendorSubscriptionIfNeeded(transaction)
    return {
      outcome: "confirmed",
      reference: internalReference,
      subscriptionPeriodEnd: periodEnd ?? null,
    }
  }

  const campayReference = metadata.campay_reference?.trim()
  if (!campayReference) {
    console.warn(
      `[vendor-subscription] Référence CamPay absente pour ${internalReference} : confirmation impossible`
    )
    return { outcome: "error", reference: internalReference }
  }

  // Vérification AUTHORETIVE : seul le statut retourné par l'API CamPay
  // peut déclencher une activation.
  let campayStatus: CampayTransactionStatus
  try {
    campayStatus = await getCampayPaymentStatus(campayReference)
  } catch (err) {
    console.error(
      `[vendor-subscription] Vérification CamPay impossible pour ${internalReference} :`,
      err instanceof Error ? err.message : err
    )
    return { outcome: "error", reference: internalReference }
  }

  const echoedReference =
    typeof campayStatus.reference === "string" ? campayStatus.reference.trim() : ""
  const externalReference =
    typeof campayStatus.external_reference === "string"
      ? campayStatus.external_reference.trim()
      : ""
  const amount = Number(campayStatus.amount)
  const currency = (campayStatus.currency ?? "").trim().toUpperCase()
  const endpoint = (campayStatus.endpoint ?? "").trim().toLowerCase()

  const integrityOk =
    (!echoedReference || echoedReference === campayReference) &&
    (!externalReference || externalReference === internalReference) &&
    Number.isFinite(amount) &&
    Math.round(amount) === transaction.amount &&
    currency === transaction.currency.trim().toUpperCase() &&
    endpoint !== "withdraw"

  if (!integrityOk) {
    console.warn(
      `[vendor-subscription] Contrôle d'intégrité échoué pour ${internalReference} (statut=${campayStatus.status}, montant=${campayStatus.amount}, devise=${campayStatus.currency}, endpoint=${campayStatus.endpoint ?? "n/a"})`
    )
    return { outcome: "mismatch", reference: internalReference }
  }

  const status = (campayStatus.status ?? "").trim().toUpperCase()

  if (status === "SUCCESSFUL") {
    // Transition atomique : un seul appelant gagne et crédite l'abonnement.
    await markTransactionCompleted(internalReference)
    const periodEnd = await activateVendorSubscriptionIfNeeded(transaction)
    return {
      outcome: "confirmed",
      reference: internalReference,
      subscriptionPeriodEnd: periodEnd ?? null,
    }
  }

  if (status === "FAILED") {
    await markTransactionFailed(internalReference)
    return { outcome: "failed", reference: internalReference }
  }

  if (status === "PENDING") {
    // Toujours en attente : aucune écriture (la transaction est déjà « pending »).
    return { outcome: "pending", reference: internalReference }
  }

  console.warn(
    `[vendor-subscription] Statut CamPay inattendu "${status}" pour ${internalReference} : confirmation refusée`
  )
  return { outcome: "error", reference: internalReference }
}
