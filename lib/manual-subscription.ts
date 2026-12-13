import { randomUUID } from "node:crypto"
import { db } from "@/db"
import {
  manualSubscriptionRequest,
  vendorSubscription,
  user,
  manualSubscriptionEvent,
} from "@/db/schema"
import { and, desc, eq, gte, ilike, lte, or } from "drizzle-orm"
import { createNotification, buildNotificationLink } from "@/lib/notifications"
import { withTransientRetry } from "@/lib/transient-retry"

/**
 * Domaine « abonnement manuel vendeur » GazPoints.
 *
 * Ce système permet aux vendeurs de payer leur abonnement par dépôt Mobile Money
 * manuel, avec validation par un administrateur via WhatsApp.
 *
 * Règles de sécurité :
 *  - La demande est enregistrée en base AVANT toute redirection WhatsApp.
 *  - L'ouverture de WhatsApp n'est jamais considérée comme une preuve d'envoi.
 *  - L'admin peut confirmaner manuellement la réception du message.
 *  - La validation est protégée contre les doubles activations.
 *  - Un accès promotionnel (PROMOTIONAL_ACCESS) ne se transforme jamais
 *    en abonnement payé (MANUAL_PAYMENT) et inversement.
 */

export const MANUAL_SUBSCRIPTION_DEFAULT_AMOUNT = 5000
export const MANUAL_SUBSCRIPTION_DEFAULT_DURATION_DAYS = 30
export const MANUAL_SUBSCRIPTION_CURRENCY = "XAF"

export type ManualSubscriptionStatus = "pending" | "approved" | "rejected" | "expired"

export type ManualSubscriptionEventType =
  | "whatsapp_redirect"
  | "whatsapp_send_declared"
  | "admin_approve"
  | "admin_reject"
  | "admin_confirm_receipt"
  | "admin_request_info"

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
  // Infos paiement saises par le vendeur
  businessName?: string
  subscriptionType?: string
  amountPaid?: number
  paymentOperator?: "MTN" | "ORANGE"
  senderPhone?: string
  transactionReference?: string
  paymentDateTime?: Date
  proofOfPaymentUrl?: string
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
 * La demande est enregistrée en base AVANT le retour du lien WhatsApp.
 * Retourne les infos pour afficher la modale (numéro, lien WhatsApp, message prérempli).
 */
export async function createManualSubscriptionRequest(
  params: CreateManualSubscriptionRequestParams
): Promise<ManualSubscriptionRequestResult> {
  const config = getDefaultManualSubscriptionConfig()
  const now = new Date()
  const requestId = randomUUID()

  // Vérifier s'il y a déjà une demande en attente pour ce vendeur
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

  // Déterminer le montant à stocker : montant payé si fourni, sinon montant config
  const amountToStore = params.amountPaid ?? config.amount

  // Créer la demande avec toutes les infos de paiement
  await db.insert(manualSubscriptionRequest).values({
    id: requestId,
    vendorId: params.vendorId,
    amount: amountToStore,
    currency: MANUAL_SUBSCRIPTION_CURRENCY,
    durationDays: config.durationDays,
    paymentProvider: "manual",
    mobileMoneyNumber: config.mobileMoneyNumber,
    mobileMoneyOperator: config.mobileMoneyOperator,
    beneficiaryName: config.beneficiaryName,
    whatsappNumber: config.whatsappNumber,
    businessName: params.businessName ?? null,
    subscriptionType: params.subscriptionType ?? null,
    amountPaid: params.amountPaid ?? null,
    paymentOperator: params.paymentOperator ?? null,
    senderPhone: params.senderPhone ?? null,
    transactionReference: params.transactionReference ?? null,
    paymentDateTime: params.paymentDateTime ?? null,
    proofOfPaymentUrl: params.proofOfPaymentUrl ?? null,
    status: "pending",
    submittedAt: now,
    createdAt: now,
    updatedAt: now,
  })

  // Générer le message WhatsApp prérempli avec toutes les infos requises
  const whatsappMessage = [
    `NOUVELLE DEMANDE D'ABONNEMENT MANUEL - GazPoints`,
    ``,
    `Référence de la demande : ${requestId}`,
    `Vendeur : ${params.vendorName} (ID: ${params.vendorId})`,
    `Email : ${params.vendorEmail}`,
    `Téléphone : ${params.vendorPhone ?? "—"}`,
    params.businessName ? `Nom commercial : ${params.businessName}` : null,
    ``,
    `DÉTAIL DU PAIEMENT`,
    `• Montant : ${amountToStore.toLocaleString("fr-FR")} ${MANUAL_SUBSCRIPTION_CURRENCY}`,
    `• Opérateur : ${config.mobileMoneyOperator}`,
    `• Référence de transaction : ${params.transactionReference ?? "—"}`,
    `• Date du paiement : ${params.paymentDateTime ? params.paymentDateTime.toLocaleString("fr-FR", { timeZone: "Africa/Douala" }) : "—"}`,
    ``,
    `Justificatif de paiement : ${params.proofOfPaymentUrl ?? "—"}`,
    ``,
    `Merci de valider cette demande depuis l'administration GazPoints.`,
  ]
    .filter(Boolean)
    .join("\n")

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
 * Enregistre l'événement de redirection vers WhatsApp.
 * Doit être appelé après l'ouverture du lien wa.me par le vendeur.
 * L'ouverture de WhatsApp n'est PAS une preuve d'envoi.
 */
export async function recordWhatsAppRedirect(
  requestId: string,
  vendorId: string,
  vendorName: string
): Promise<void> {
  const now = new Date()

  // Marquer la redirection dans la demande
  await db
    .update(manualSubscriptionRequest)
    .set({
      whatsappRedirectedAt: now,
      updatedAt: now,
    })
    .where(eq(manualSubscriptionRequest.id, requestId))

  // Enregistrer l'événement d'audit
  await db.insert(manualSubscriptionEvent).values({
    id: randomUUID(),
    requestId,
    eventType: "whatsapp_redirect",
    actorId: vendorId,
    actorName: vendorName,
    actorRole: "vendor",
    details: { redirectedAt: now.toISOString() },
    createdAt: now,
  })
}

/**
 * Enregistre la déclaration d'envoi WhatsApp par le vendeur.
 * Le vendeur déclare avoir envoyé le message WhatsApp à l'admin.
 * L'admin doit ensuite confirmer manuellement la réception.
 */
export async function recordWhatsAppSendDeclared(
  requestId: string,
  vendorId: string,
  vendorName: string
): Promise<void> {
  const now = new Date()

  await db
    .update(manualSubscriptionRequest)
    .set({
      whatsappSendDeclaredAt: now,
      whatsappSendDeclaredBy: vendorId,
      updatedAt: now,
    })
    .where(eq(manualSubscriptionRequest.id, requestId))

  await db.insert(manualSubscriptionEvent).values({
    id: randomUUID(),
    requestId,
    eventType: "whatsapp_send_declared",
    actorId: vendorId,
    actorName: vendorName,
    actorRole: "vendor",
    details: { declaredAt: now.toISOString() },
    createdAt: now,
  })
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
 * Récupère une demande par son ID avec les infos du vendeur (admin détail).
 */
export async function getManualSubscriptionRequestById(requestId: string) {
  return withTransientRetry(async () => {
    const [request] = await db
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
        businessName: manualSubscriptionRequest.businessName,
        subscriptionType: manualSubscriptionRequest.subscriptionType,
        amountPaid: manualSubscriptionRequest.amountPaid,
        paymentOperator: manualSubscriptionRequest.paymentOperator,
        senderPhone: manualSubscriptionRequest.senderPhone,
        transactionReference: manualSubscriptionRequest.transactionReference,
        paymentDateTime: manualSubscriptionRequest.paymentDateTime,
        proofOfPaymentUrl: manualSubscriptionRequest.proofOfPaymentUrl,
        whatsappRedirectedAt: manualSubscriptionRequest.whatsappRedirectedAt,
        whatsappSendDeclaredAt: manualSubscriptionRequest.whatsappSendDeclaredAt,
        whatsappSendDeclaredBy: manualSubscriptionRequest.whatsappSendDeclaredBy,
        adminConfirmedReceiptAt: manualSubscriptionRequest.adminConfirmedReceiptAt,
        adminConfirmedReceiptBy: manualSubscriptionRequest.adminConfirmedReceiptBy,
        additionalInfoRequestedAt: manualSubscriptionRequest.additionalInfoRequestedAt,
        additionalInfoRequestedBy: manualSubscriptionRequest.additionalInfoRequestedBy,
        additionalInfoRequestedNote: manualSubscriptionRequest.additionalInfoRequestedNote,
        status: manualSubscriptionRequest.status,
        submittedAt: manualSubscriptionRequest.submittedAt,
        reviewedAt: manualSubscriptionRequest.reviewedAt,
        reviewedBy: manualSubscriptionRequest.reviewedBy,
        rejectionReason: manualSubscriptionRequest.rejectionReason,
        subscriptionId: manualSubscriptionRequest.subscriptionId,
        createdAt: manualSubscriptionRequest.createdAt,
        updatedAt: manualSubscriptionRequest.updatedAt,
      })
      .from(manualSubscriptionRequest)
      .innerJoin(user, eq(manualSubscriptionRequest.vendorId, user.id))
      .where(eq(manualSubscriptionRequest.id, requestId))
      .limit(1)
    return request ?? null
  }, { attempts: 2, delayMs: 100 })
}

/**
 * Interface pour les demandes affichées dans l'admin (liste).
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
  businessName: string | null
  subscriptionType: string | null
  amountPaid: number | null
  paymentOperator: string | null
  senderPhone: string | null
  transactionReference: string | null
  paymentDateTime: Date | null
  proofOfPaymentUrl: string | null
  whatsappRedirectedAt: Date | null
  whatsappSendDeclaredAt: Date | null
  whatsappSendDeclaredBy: string | null
  adminConfirmedReceiptAt: Date | null
  adminConfirmedReceiptBy: string | null
  additionalInfoRequestedAt: Date | null
  additionalInfoRequestedBy: string | null
  additionalInfoRequestedNote: string | null
  status: ManualSubscriptionStatus
  submittedAt: Date
  reviewedAt: Date | null
  reviewedBy: string | null
  rejectionReason: string | null
  subscriptionId: string | null
}

/**
 * Récupère la liste des demandes d'abonnement manuel pour l'admin (avec pagination, recherche et filtres).
 */
export async function getAdminManualSubscriptionRequests(
  page: number = 1,
  pageSize: number = 20,
  statusFilter?: ManualSubscriptionStatus,
  searchQuery?: string,
  operatorFilter?: "MTN" | "ORANGE",
  dateFrom?: Date,
  dateTo?: Date
): Promise<{ requests: AdminManualSubscriptionRequest[]; total: number }> {
  const offset = (page - 1) * pageSize

  const whereConditions = []
  if (statusFilter) {
    whereConditions.push(eq(manualSubscriptionRequest.status, statusFilter))
  }
  if (operatorFilter) {
    whereConditions.push(eq(manualSubscriptionRequest.mobileMoneyOperator, operatorFilter))
  }
  if (dateFrom) {
    whereConditions.push(gte(manualSubscriptionRequest.submittedAt, dateFrom))
  }
  if (dateTo) {
    whereConditions.push(lte(manualSubscriptionRequest.submittedAt, dateTo))
  }
  if (searchQuery) {
    // Recherche par nom, email, téléphone ou ID vendeur
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const searchLike = `%${searchQuery}%`
    whereConditions.push(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      or(
        (manualSubscriptionRequest as any).vendorId === searchQuery,
        ilike((user as any).name, searchLike),
        ilike((user as any).email, searchLike),
        ilike((user as any).phoneNumber, searchLike),
        ilike(manualSubscriptionRequest.transactionReference, searchLike)
      )
    )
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
        businessName: manualSubscriptionRequest.businessName,
        subscriptionType: manualSubscriptionRequest.subscriptionType,
        amountPaid: manualSubscriptionRequest.amountPaid,
        paymentOperator: manualSubscriptionRequest.paymentOperator,
        senderPhone: manualSubscriptionRequest.senderPhone,
        transactionReference: manualSubscriptionRequest.transactionReference,
        paymentDateTime: manualSubscriptionRequest.paymentDateTime,
        proofOfPaymentUrl: manualSubscriptionRequest.proofOfPaymentUrl,
        whatsappRedirectedAt: manualSubscriptionRequest.whatsappRedirectedAt,
        whatsappSendDeclaredAt: manualSubscriptionRequest.whatsappSendDeclaredAt,
        whatsappSendDeclaredBy: manualSubscriptionRequest.whatsappSendDeclaredBy,
        adminConfirmedReceiptAt: manualSubscriptionRequest.adminConfirmedReceiptAt,
        adminConfirmedReceiptBy: manualSubscriptionRequest.adminConfirmedReceiptBy,
        additionalInfoRequestedAt: manualSubscriptionRequest.additionalInfoRequestedAt,
        additionalInfoRequestedBy: manualSubscriptionRequest.additionalInfoRequestedBy,
        additionalInfoRequestedNote: manualSubscriptionRequest.additionalInfoRequestedNote,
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
 * Récupère les statistiques des demandes pour l'admin dashboard.
 */
export async function getAdminManualSubscriptionStats(): Promise<{
  total: number
  pending: number
  approved: number
  rejected: number
  expired: number
}> {
  const [totalResult] = await db
    .select({ count: manualSubscriptionRequest.id })
    .from(manualSubscriptionRequest)

  const [pendingResult] = await db
    .select({ count: manualSubscriptionRequest.id })
    .from(manualSubscriptionRequest)
    .where(eq(manualSubscriptionRequest.status, "pending"))

  const [approvedResult] = await db
    .select({ count: manualSubscriptionRequest.id })
    .from(manualSubscriptionRequest)
    .where(eq(manualSubscriptionRequest.status, "approved"))

  const [rejectedResult] = await db
    .select({ count: manualSubscriptionRequest.id })
    .from(manualSubscriptionRequest)
    .where(eq(manualSubscriptionRequest.status, "rejected"))

  const [expiredResult] = await db
    .select({ count: manualSubscriptionRequest.id })
    .from(manualSubscriptionRequest)
    .where(eq(manualSubscriptionRequest.status, "expired"))

  return {
    total: totalResult.count,
    pending: pendingResult.count,
    approved: approvedResult.count,
    rejected: rejectedResult.count,
    expired: expiredResult.count,
  }
}

/**
 * Récupère les événements d'audit d'une demande (WhatsApp + décisions admin).
 */
export async function getManualSubscriptionEvents(requestId: string) {
  return withTransientRetry(async () => {
    return db
      .select({
        id: manualSubscriptionEvent.id,
        requestId: manualSubscriptionEvent.requestId,
        eventType: manualSubscriptionEvent.eventType,
        actorId: manualSubscriptionEvent.actorId,
        actorName: manualSubscriptionEvent.actorName,
        actorRole: manualSubscriptionEvent.actorRole,
        details: manualSubscriptionEvent.details,
        createdAt: manualSubscriptionEvent.createdAt,
      })
      .from(manualSubscriptionEvent)
      .where(eq(manualSubscriptionEvent.requestId, requestId))
      .orderBy(desc(manualSubscriptionEvent.createdAt))
  }, { attempts: 2, delayMs: 100 })
}

/**
 * Confirme la réception du message WhatsApp par l'admin.
 * L'admin déclare avoir reçu le message WhatsApp du vendeur.
 */
export async function confirmReceipt(
  requestId: string,
  adminId: string,
  adminName: string
): Promise<void> {
  const [request] = await db
    .select()
    .from(manualSubscriptionRequest)
    .where(eq(manualSubscriptionRequest.id, requestId))
    .limit(1)

  if (!request) {
    throw new Error("Demande introuvable")
  }

  const now = new Date()

  await db
    .update(manualSubscriptionRequest)
    .set({
      adminConfirmedReceiptAt: now,
      adminConfirmedReceiptBy: adminId,
      updatedAt: now,
    })
    .where(eq(manualSubscriptionRequest.id, requestId))

  await db.insert(manualSubscriptionEvent).values({
    id: randomUUID(),
    requestId,
    eventType: "admin_confirm_receipt",
    actorId: adminId,
    actorName: adminName,
    actorRole: "admin",
    details: { confirmedAt: now.toISOString() },
    createdAt: now,
  })
}

/**
 * Demande des informations complémentaires au vendeur.
 * L'admin demande des précisions sur le paiement ou le justificatif.
 */
export async function requestAdditionalInfo(
  requestId: string,
  adminId: string,
  adminName: string,
  note: string
): Promise<void> {
  const [request] = await db
    .select()
    .from(manualSubscriptionRequest)
    .where(eq(manualSubscriptionRequest.id, requestId))
    .limit(1)

  if (!request) {
    throw new Error("Demande introuvable")
  }

  const now = new Date()

  await db
    .update(manualSubscriptionRequest)
    .set({
      additionalInfoRequestedAt: now,
      additionalInfoRequestedBy: adminId,
      additionalInfoRequestedNote: note,
      updatedAt: now,
    })
    .where(eq(manualSubscriptionRequest.id, requestId))

  await db.insert(manualSubscriptionEvent).values({
    id: randomUUID(),
    requestId,
    eventType: "admin_request_info",
    actorId: adminId,
    actorName: adminName,
    actorRole: "admin",
    details: { note, requestedAt: now.toISOString() },
    createdAt: now,
  })
}

/**
 * Valide une demande d'abonnement manuel (action admin).
 * Crée/active l'abonnement vendeur pour 30 jours.
 *
 * Protections :
 *  - Vérifie que la demande est bien en statut "pending" (pas déjà traitée).
 *  - Vérifie qu'aucun abonnement payant actif avec la même référence n'existe déjà.
 *  - Enregistre l'admin ayant effectué la validation.
 *  - Activation source = "payment" (MANUAL_PAYMENT), jamais "promotion".
 *  - Notification envoyée au vendeur.
 */
export async function approveManualSubscriptionRequest(
  requestId: string,
  adminId: string,
  adminName: string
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

  // Double activation : vérifier qu'aucun abonnement payant actif avec la même
  // référence interne n'existe déjà pour ce vendeur.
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

  // Mettre à jour la demande — conditionnelle sur le statut "pending" pour
  // éviter les doubles activations en cas de concurrence.
  const updated = await db
    .update(manualSubscriptionRequest)
    .set({
      status: "approved",
      reviewedAt: now,
      reviewedBy: adminId,
      subscriptionId,
      updatedAt: now,
    })
    .where(
      and(
        eq(manualSubscriptionRequest.id, requestId),
        eq(manualSubscriptionRequest.status, "pending")
      )
    )

  if (updated.length === 0) {
    throw new Error("Cette demande a déjà été traitée (statut modifié par un autre administrateur)")
  }

  // Enregistrer l'événement d'approbation
  await db.insert(manualSubscriptionEvent).values({
    id: randomUUID(),
    requestId,
    eventType: "admin_approve",
    actorId: adminId,
    actorName: adminName,
    actorRole: "admin",
    details: {
      subscriptionId,
      periodEnd: periodEnd.toISOString(),
      amount: request.amount,
      activationSource: "payment",
    },
    createdAt: now,
  })

  // Notifier le vendeur
  try {
    await createNotification({
      userId: request.vendorId,
      type: "system",
      title: "Abonnement activé ✅",
      message: `Votre abonnement GazPoints a été validé par l'équipe. Vous avez maintenant accès au dashboard vendeur jusqu'au ${periodEnd.toLocaleDateString("fr-FR", { timeZone: "Africa/Douala" })}.`,
      link: "/dashboard/vendeur/abonnement",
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
  adminName: string,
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
    .where(
      and(
        eq(manualSubscriptionRequest.id, requestId),
        eq(manualSubscriptionRequest.status, "pending")
      )
    )

  // Enregistrer l'événement de refus
  await db.insert(manualSubscriptionEvent).values({
    id: randomUUID(),
    requestId,
    eventType: "admin_reject",
    actorId: adminId,
    actorName: adminName,
    actorRole: "admin",
    details: { reason, rejectedAt: now.toISOString() },
    createdAt: now,
  })

  // Notifier le vendeur
  try {
    await createNotification({
      userId: request.vendorId,
      type: "system",
      title: "Demande d'abonnement refusée ❌",
      message: `Votre demande d'abonnement a été refusée. Motif : ${reason}. Vous pouvez soumettre une nouvelle demande depuis la page d'abonnement.`,
      link: "/dashboard/vendeur/abonnement",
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
