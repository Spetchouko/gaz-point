import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { manualSubscriptionRequest, vendorSubscription, user } from "@/db/schema"
import { and, desc, eq, ne } from "drizzle-orm"
import { createNotification, buildNotificationLink } from "@/lib/notifications"
import { withTransientRetry } from "@/lib/transient-retry"

/**
 * Domaine « abonnement manuel vendeur » GazPoints.
 *
 * Ce système permet aux vendeurs de payer leur abonnement par dépôt Mobile Money
 * manuel, avec validation par un administrateur via WhatsApp.
 */

export const MANUAL_SUBSCRIPTION_DEFAULT_AMOUNT = 5000
export const MANUAL_SUBSCRIPTION_DEFAULT_DURATION_DAYS = 30
export const MANUAL_SUBSCRIPTION_CURRENCY = "XAF"

export type ManualSubscriptionStatus = "pending" | "approved" | "rejected" | "expired"
export interface ManualSubscriptionConfig {
  mobileMoneyNumber: string
  mobileMoneyOperator: "MTN" | "ORANGE"
  beneficiaryName?: string
  whatsappNumber: string
  amount: number
  currency: string
  durationDays: number
}

/** Configuration par défaut (surchargée par config admin en base) */
export function getDefaultManualSubscriptionConfig(): ManualSubscriptionConfig {
  return {
    mobileMoneyNumber: process.env.MANUAL_MOBILE_MONEY_NUMBER ?? "+237 672 07 25 50",
    mobileMoneyOperator: (process.env.MANUAL_MOBILE_MONEY_OPERATOR as "MTN" | "ORANGE") ?? "MTN",
    beneficiaryName: process.env.MANUAL_BENEFICIARY_NAME ?? "Petchouko Solomon",
    whatsappNumber: process.env.MANUAL_WHATSAPP_NUMBER ?? "237672072550",
    amount: Number(process.env.MANUAL_SUBSCRIPTION_AMOUNT) || MANUAL_SUBSCRIPTION_DEFAULT_AMOUNT,
    currency: MANUAL_SUBSCRIPTION_CURRENCY,
    durationDays: Number(process.env.MANUAL_SUBSCRIPTION_DURATION_DAYS) || MANUAL_SUBSCRIPTION_DEFAULT_DURATION_DAYS,
  }
}

export interface CreateManualSubscriptionRequestParams {
  vendorId: string
  vendorName: string
  vendorEmail: string
  vendorPhone: string | null
}

export interface ManualSubscriptionRequestResult {
  id: string
  status: ManualSubscriptionStatus
  submittedAt: Date
  config: ManualSubscriptionConfig
  whatsappUrl: string
  whatsappMessage: string
}

/**
 * Crée une demande d'abonnement manuel pour un vendeur.
 * Retourne les infos pour afficher la modale (numéro, lien WhatsApp, message prérempli).
 */
export async function createManualSubscriptionRequest(
  params: CreateManualSubscriptionRequestParams
): Promise<ManualSubscriptionRequestResult> {
  const config = getDefaultManualSubscriptionConfig()
  const now = new Date()
  const requestId = randomUUID()

  // Vérifier s'il y a déjà une demande en attente
  const [existingPending] = await db
    .select()
    .from(manualSubscriptionRequest)
    .where(
      and(
        eq(manualSubscriptionRequest.vendorId, params.vendorId),
        eq(manualSubscriptionRequest.status, "pending")
      )
    )
    .limit(1)

  if (existingPending) {
    throw new Error("Une demande d'abonnement est déjà en cours de validation. Veuillez patienter.")
  }

  // Créer la demande
  await db.insert(manualSubscriptionRequest).values({
    id: requestId,
    vendorId: params.vendorId,
    amount: config.amount,
    currency: MANUAL_SUBSCRIPTION_CURRENCY,
    durationDays: config.durationDays,
    mobileMoneyNumber: config.mobileMoneyNumber,
    mobileMoneyOperator: config.mobileMoneyOperator,
    beneficiaryName: config.beneficiaryName,
    whatsappNumber: config.whatsappNumber,
    status: "pending",
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  })

  // Générer le message WhatsApp prérempli
  const whatsappMessage = `Bonjour, je suis ${params.vendorName} (ID: ${params.vendorId}). Je viens d'effectuer un dépôt de ${config.amount.toLocaleString("fr-FR")} FCFA pour mon abonnement GazPoints. Voici mon reçu.`
  const whatsappUrl = `https://wa.me/${config.whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(whatsappMessage)}`

  return {
    id: requestId,
    status: "pending",
    submittedAt: now,
    config,
    whatsappUrl,
    whatsappMessage,
  }
}

/**
 * Récupère la demande d'abonnement manuel en cours pour un vendeur.
 */
export async function getPendingManualSubscriptionRequest(vendorId: string) {
  return withTransientRetry(async () => {
    const [request] = await db
      .select()
      .from(manualSubscriptionRequest)
      .where(
        and(
          eq(manualSubscriptionRequest.vendorId, vendorId),
          eq(manualSubscriptionRequest.status, "pending")
        )
      )
      .limit(1)
    return request ?? null
  }, { attempts: 2, delayMs: 100 })
}

/**
 * Récupère l'historique des demandes d'abonnement manuel d'un vendeur.
 */
export async function getManualSubscriptionRequestHistory(vendorId: string) {
  return withTransientRetry(async () => {
    return db
      .select()
      .from(manualSubscriptionRequest)
      .where(eq(manualSubscriptionRequest.vendorId, vendorId))
      .orderBy(desc(manualSubscriptionRequest.submittedAt))
      .limit(50)
  }, { attempts: 2, delayMs: 100 })
}

/**
 * Interface pour les demandes affichées dans l'admin.
 */
export interface AdminManualSubscriptionRequest {
  id: string
  vendorId: string
  vendorName: string
  vendorEmail: string
  vendorPhone: string | null
  amount: number
  currency: string
  durationDays: number
  mobileMoneyNumber: string
  mobileMoneyOperator: string
  beneficiaryName: string | null
  whatsappNumber: string
  status: ManualSubscriptionStatus
  submittedAt: Date
  reviewedAt: Date | null
  reviewedBy: string | null
  rejectionReason: string | null
  subscriptionId: string | null
}

/**
 * Récupère la liste des demandes d'abonnement manuel pour l'admin (avec pagination).
 */
export async function getAdminManualSubscriptionRequests(
  page: number = 1,
  pageSize: number = 20,
  statusFilter?: ManualSubscriptionStatus
): Promise<{ requests: AdminManualSubscriptionRequest[]; total: number }> {
  const offset = (page - 1) * pageSize

  const whereConditions = []
  if (statusFilter) {
    whereConditions.push(eq(manualSubscriptionRequest.status, statusFilter))
  }

  const [requests, totalResult] = await Promise.all([
    db
      .select({
        id: manualSubscriptionRequest.id,
        vendorId: manualSubscriptionRequest.vendorId,
        vendorName: user.name,
        vendorEmail: user.email,
        vendorPhone: user.phoneNumber,
        amount: manualSubscriptionRequest.amount,
        currency: manualSubscriptionRequest.currency,
        durationDays: manualSubscriptionRequest.durationDays,
        mobileMoneyNumber: manualSubscriptionRequest.mobileMoneyNumber,
        mobileMoneyOperator: manualSubscriptionRequest.mobileMoneyOperator,
        beneficiaryName: manualSubscriptionRequest.beneficiaryName,
        whatsappNumber: manualSubscriptionRequest.whatsappNumber,
        status: manualSubscriptionRequest.status,
        submittedAt: manualSubscriptionRequest.submittedAt,
        reviewedAt: manualSubscriptionRequest.reviewedAt,
        reviewedBy: manualSubscriptionRequest.reviewedBy,
        rejectionReason: manualSubscriptionRequest.rejectionReason,
        subscriptionId: manualSubscriptionRequest.subscriptionId,
      })
      .from(manualSubscriptionRequest)
      .innerJoin(user, eq(manualSubscriptionRequest.vendorId, user.id))
      .where(whereConditions.length > 0 ? and(...whereConditions) : undefined)
      .orderBy(desc(manualSubscriptionRequest.submittedAt))
      .limit(pageSize)
      .offset(offset),
    db
      .select({ count: manualSubscriptionRequest.id })
      .from(manualSubscriptionRequest)
      .where(whereConditions.length > 0 ? and(...whereConditions) : undefined),
  ])

  return {
    requests: requests as AdminManualSubscriptionRequest[],
    total: totalResult.length,
  }
}

/**
 * Valide une demande d'abonnement manuel (action admin).
 * Crée/active l'abonnement vendeur pour 30 jours.
 */
export async function approveManualSubscriptionRequest(
  requestId: string,
  adminId: string
): Promise<{ subscriptionId: string; periodEnd: Date }> {
  const now = new Date()

  // Récupérer la demande
  const [request] = await db
    .select()
    .from(manualSubscriptionRequest)
    .where(eq(manualSubscriptionRequest.id, requestId))
    .limit(1)

  if (!request) {
    throw new Error("Demande introuvable")
  }
  if (request.status !== "pending") {
    throw new Error(`Cette demande a déjà été traitée (statut: ${request.status})`)
  }

  const periodEnd = new Date(now.getTime() + request.durationDays * 24 * 60 * 60 * 1000)
  const internalReference = `manual_${requestId}`

  // Créer ou mettre à jour l'abonnement vendeur
  const [existingSub] = await db
    .select()
    .from(vendorSubscription)
    .where(eq(vendorSubscription.vendorId, request.vendorId))
    .limit(1)

  let subscriptionId: string

  if (!existingSub) {
    subscriptionId = randomUUID()
    await db.insert(vendorSubscription).values({
      id: subscriptionId,
      vendorId: request.vendorId,
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      lastPaymentAt: now,
      lastPaymentReference: internalReference,
      amount: request.amount,
      currency: request.currency,
      activationSource: "payment",
      createdAt: now,
      updatedAt: now,
    })
  } else {
    subscriptionId = existingSub.id
    const currentEnd = existingSub.currentPeriodEnd ? new Date(existingSub.currentPeriodEnd) : null
    const stillActive = existingSub.status === "active" && currentEnd !== null && currentEnd.getTime() > now.getTime()

    const periodStart = stillActive && existingSub.currentPeriodStart
      ? new Date(existingSub.currentPeriodStart)
      : now
    const newPeriodEnd = stillActive && currentEnd
      ? new Date(currentEnd.getTime() + request.durationDays * 24 * 60 * 60 * 1000)
      : periodEnd

    await db
      .update(vendorSubscription)
      .set({
        status: "active",
        currentPeriodStart: periodStart,
        currentPeriodEnd: newPeriodEnd,
        lastPaymentAt: now,
        lastPaymentReference: internalReference,
        activationSource: "payment",
        updatedAt: now,
      })
      .where(eq(vendorSubscription.vendorId, request.vendorId))
  }

  // Mettre à jour la demande
  await db
    .update(manualSubscriptionRequest)
    .set({
      status: "approved",
      reviewedAt: now,
      reviewedBy: adminId,
      subscriptionId,
      updatedAt: now,
    })
    .where(eq(manualSubscriptionRequest.id, requestId))

  // Notifier le vendeur
  try {
    await createNotification({
      userId: request.vendorId,
      type: "system",
      title: "Abonnement activé ✅",
      message: `Votre abonnement GazPoints a été validé par l'équipe. Vous avez maintenant accès au dashboard vendeur jusqu'au ${periodEnd.toLocaleDateString("fr-FR", { timeZone: "Africa/Douala" })}.`,
      link: buildNotificationLink("vendor", request.vendorId, "abonnement"),
    })
  } catch {
    // Ignorer les erreurs de notification
  }

  return { subscriptionId, periodEnd }
}

/**
 * Refuse une demande d'abonnement manuel (action admin).
 */
export async function rejectManualSubscriptionRequest(
  requestId: string,
  adminId: string,
  reason: string
): Promise<void> {
  const now = new Date()

  const [request] = await db
    .select()
    .from(manualSubscriptionRequest)
    .where(eq(manualSubscriptionRequest.id, requestId))
    .limit(1)

  if (!request) {
    throw new Error("Demande introuvable")
  }
  if (request.status !== "pending") {
    throw new Error(`Cette demande a déjà été traitée (statut: ${request.status})`)
  }

  await db
    .update(manualSubscriptionRequest)
    .set({
      status: "rejected",
      reviewedAt: now,
      reviewedBy: adminId,
      rejectionReason: reason,
      updatedAt: now,
    })
    .where(eq(manualSubscriptionRequest.id, requestId))

  // Notifier le vendeur
  try {
    await createNotification({
      userId: request.vendorId,
      type: "system",
      title: "Demande d'abonnement refusée ❌",
      message: `Votre demande d'abonnement a été refusée. Motif : ${reason}. Vous pouvez soumettre une nouvelle demande depuis la page d'abonnement.`,
      link: buildNotificationLink("vendor", request.vendorId, "abonnement"),
    })
  } catch {
    // Ignorer les erreurs de notification
  }
}

/**
 * Vérifie si le fournisseur de paiement actif est "manual".
 * Le paiement manuel est maintenant le seul mode supporté.
 */
export function isManualPaymentProviderActive(): boolean {
  return true
}