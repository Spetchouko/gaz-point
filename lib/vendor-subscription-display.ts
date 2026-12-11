/**
 * Résolution centralisée et déterministe du message d'abonnement vendeur.
 *
 * Ce module est volontairement pur (aucun accès BDD, aucune dépendance
 * serveur) : les mêmes règles s'appliquent côté serveur (layout, API) et
 * côté client. Il distingue explicitement :
 *  - l'abonnement payant (`vendor_subscription`) actif ou expiré,
 *  - l'accès promotionnel (`vendor_promo_access`) actif ou expiré,
 *  - l'absence totale d'historique.
 *
 * Un vendeur n'ayant jamais souscrit d'abonnement payant ne peut donc
 * jamais produire le message « Abonnement expiré » : ce cas exige une
 * ligne `vendor_subscription` issue d'un paiement réel.
 *
 * Priorité (une seule situation affichée) :
 *  1. abonnement payant actif
 *  2. accès promotionnel actif
 *  3. abonnement payant expiré (historique payant existant)
 *  4. accès promotionnel expiré (historique promo existant)
 *  5. aucun abonnement souscrit
 *
 * Le statut est toujours déduit des dates réelles de fin de période
 * comparées à `now` (instants absolus). En cas d'erreur de récupération
 * des données, l'appelant doit utiliser le statut `unknown` plutôt
 * qu'inventer une situation.
 */

export type VendorSubscriptionDisplayKind =
  | "paid_active"
  | "paid_expired"
  | "none"
  | "promo_active"
  | "promo_expired"
  | "manual_pending"
  | "manual_rejected"
  | "unknown"

export type VendorSubscriptionAccessSource = "subscription" | "promo" | "none"

export interface VendorPaidSubscriptionSnapshot {
  status?: string | null
  currentPeriodStart?: Date | string | null
  currentPeriodEnd?: Date | string | null
  lastPaymentAt?: Date | string | null
}

export interface VendorPromoSnapshot {
  status?: string | null
  periodStart?: Date | string | null
  periodEnd?: Date | string | null
}

export interface VendorSubscriptionDisplay {
  kind: VendorSubscriptionDisplayKind
  /** Titre court, libellé exact de la situation. */
  title: string
  /** Message complet et explicite, avec la date réelle si elle existe. */
  message: string
  hasAccess: boolean
  accessSource: VendorSubscriptionAccessSource
  /** Fin de période payante au format ISO, ou null si inconnue. */
  subscriptionEndDate: string | null
  /** Fin du dernier accès promotionnel connu au format ISO, ou null. */
  promoEndDate: string | null
  /** Jours restants de l'accès actif (payant ou promo), ou null. */
  daysRemaining: number | null
}

/** Affichage neutre quand le statut réel n'a pas pu être récupéré. */
export const UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY: VendorSubscriptionDisplay = {
  kind: "unknown",
  title: "",
  message: "",
  hasAccess: false,
  accessSource: "none",
  subscriptionEndDate: null,
  promoEndDate: null,
  daysRemaining: null,
}

const DAY_MS = 1000 * 60 * 60 * 24

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * Formate une date au format français dans le fuseau du Cameroun
 * (Africa/Douala), indépendamment du fuseau du serveur ou du navigateur.
 * La comparaison des instants, elle, reste faite sur les valeurs absolues.
 */
function formatDateFr(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Douala",
  }).format(date)
}

function daysUntil(end: Date, now: Date): number {
  return Math.ceil((end.getTime() - now.getTime()) / DAY_MS)
}

/** Vrai si l'abonnement payant est actif à l'instant `now`. */
export function isPaidSubscriptionActiveAt(
  subscription: VendorPaidSubscriptionSnapshot | null | undefined,
  now: Date = new Date()
): boolean {
  if (!subscription || subscription.status !== "active") return false
  const end = toDate(subscription.currentPeriodEnd)
  if (!end || end <= now) return false
  const start = toDate(subscription.currentPeriodStart)
  return start === null || start <= now
}

/** Vrai si cet accès promotionnel est actif à l'instant `now`. */
export function isPromoActiveAt(
  promo: VendorPromoSnapshot | null | undefined,
  now: Date = new Date()
): boolean {
  if (!promo || promo.status !== "active") return false
  const end = toDate(promo.periodEnd)
  if (!end || end <= now) return false
  const start = toDate(promo.periodStart)
  return start === null || start <= now
}

/**
 * Vrai si le vendeur a déjà souscrit un abonnement payant par le passé.
 * La ligne `vendor_subscription` n'est créée qu'à la confirmation d'un
 * paiement réel (cf. activation GeniusPay/CamPay) ; on exige en plus une
 * trace de paiement ou de période pour ne jamais confondre une ligne
 * vide avec un abonnement expiré.
 */
function hasPaidSubscriptionHistory(
  subscription: VendorPaidSubscriptionSnapshot | null | undefined
): boolean {
  if (!subscription) return false
  if (toDate(subscription.lastPaymentAt) !== null) return true
  if (toDate(subscription.currentPeriodEnd) !== null) return true
  if (toDate(subscription.currentPeriodStart) !== null) return true
  const status = subscription.status
  return status === "active" || status === "past_due" || status === "cancelled"
}

export interface ResolveVendorSubscriptionDisplayInput {
  /** Ligne d'abonnement payant du vendeur, ou null si aucune souscription. */
  subscription: VendorPaidSubscriptionSnapshot | null
  /** Tout l'historique d'accès promotionnels du vendeur (tous statuts). */
  promos: VendorPromoSnapshot[]
  /** Demande d'abonnement manuel en attente, si applicable. */
  manualRequest?: { status: "pending" | "rejected"; submittedAt: Date; amount: number } | null
  now?: Date
}

/**
 * Détermine la situation réelle unique du vendeur et le message associé.
 */
export function resolveVendorSubscriptionDisplay(
  input: ResolveVendorSubscriptionDisplayInput
): VendorSubscriptionDisplay {
  const now = input.now ?? new Date()
  const subscription = input.subscription
  const promos = input.promos ?? []
  const manualRequest = input.manualRequest ?? null

  const subscriptionEnd = toDate(subscription?.currentPeriodEnd)
  const subscriptionEndDate = subscriptionEnd ? subscriptionEnd.toISOString() : null

  const activePromos = promos.filter((promo) => isPromoActiveAt(promo, now))
  const activePromoEnd = activePromos.reduce<Date | null>((latest, promo) => {
    const end = toDate(promo.periodEnd)
    if (!end) return latest
    return latest === null || end > latest ? end : latest
  }, null)
  const latestPromoEnd = promos.reduce<Date | null>((latest, promo) => {
    const end = toDate(promo.periodEnd)
    if (!end) return latest
    return latest === null || end > latest ? end : latest
  }, null)
  const promoEndDate = latestPromoEnd ? latestPromoEnd.toISOString() : null

  // 1. Abonnement payant actif : prioritaire, y compris après un accès promo.
  if (isPaidSubscriptionActiveAt(subscription, now) && subscriptionEnd) {
    return {
      kind: "paid_active",
      title: "Votre abonnement est activé !",
      message: "Votre abonnement est activé ! Votre paiement a été validé. Vous bénéficiez d'un accès complet à toutes les fonctionnalités de votre espace vendeur pendant 30 jours.",
      hasAccess: true,
      accessSource: "subscription",
      subscriptionEndDate,
      promoEndDate,
      daysRemaining: daysUntil(subscriptionEnd, now),
    }
  }

  // 2. Accès promotionnel actif (bénéficiaire promo, jamais un abonné payant).
  if (activePromoEnd) {
    return {
      kind: "promo_active",
      title: "Félicitations ! Vous bénéficiez d'un accès promotionnel offert par GazPoints.",
      message: "Félicitations ! Vous bénéficiez d'un accès promotionnel offert par GazPoints. Profitez pleinement de toutes les fonctionnalités de votre espace vendeur pendant la période qui vous a été accordée.",
      hasAccess: true,
      accessSource: "promo",
      subscriptionEndDate,
      promoEndDate,
      daysRemaining: daysUntil(activePromoEnd, now),
    }
  }

  // 3. Abonnement payant expiré : uniquement si un paiement a réellement eu
  // lieu et que la période réelle est terminée (ou le statut soldé).
  const paidPeriodEnded = subscriptionEnd !== null && subscriptionEnd <= now
  const paidEndedByStatus =
    subscription?.status === "past_due" || subscription?.status === "cancelled"
  if (hasPaidSubscriptionHistory(subscription) && (paidPeriodEnded || paidEndedByStatus)) {
    return {
      kind: "paid_expired",
      title: "Abonnement expiré",
      message: subscriptionEnd
        ? `Votre abonnement payant a expiré le ${formatDateFr(subscriptionEnd)}. Renouvelez-le pour retrouver l'accès à votre dashboard vendeur.`
        : "Votre abonnement payant a expiré. Renouvelez-le pour retrouver l'accès à votre dashboard vendeur.",
      hasAccess: false,
      accessSource: "none",
      subscriptionEndDate,
      promoEndDate,
      daysRemaining: null,
    }
  }

  // 4. Accès promotionnel expiré : un accès promo passé est terminé.
  // Un accès simplement programmé dans le futur n'est ni actif ni expiré.
  const endedPromos = promos.filter((promo) => {
    const end = toDate(promo.periodEnd)
    return (
      promo.status === "expired" ||
      promo.status === "revoked" ||
      (end !== null && end <= now)
    )
  })
  const latestEndedPromoEnd = endedPromos.reduce<Date | null>((latest, promo) => {
    const end = toDate(promo.periodEnd)
    if (!end || end > now) return latest
    return latest === null || end > latest ? end : latest
  }, null)
  if (endedPromos.length > 0) {
    return {
      kind: "promo_expired",
      title: "Accès promotionnel expiré",
      message: latestEndedPromoEnd
        ? `L'accès promotionnel accordé par l'administrateur a expiré le ${formatDateFr(latestEndedPromoEnd)}. Souscrivez un abonnement payant pour continuer à utiliser votre dashboard vendeur.`
        : "L'accès promotionnel accordé par l'administrateur a expiré. Souscrivez un abonnement payant pour continuer à utiliser votre dashboard vendeur.",
      hasAccess: false,
      accessSource: "none",
      subscriptionEndDate,
      promoEndDate,
      daysRemaining: null,
    }
  }

  // 5. Demande d'abonnement manuel en attente (prioritaire sur "aucun abonnement").
  if (manualRequest?.status === "pending") {
    const submittedAtFr = formatDateFr(manualRequest.submittedAt)
    return {
      kind: "manual_pending",
      title: "Paiement en attente de validation",
      message: `Votre demande d'abonnement de ${manualRequest.amount.toLocaleString("fr-FR")} FCFA a été soumise le ${submittedAtFr}. Elle est en cours de vérification par notre équipe. Votre dashboard sera activé dès validation.`,
      hasAccess: false,
      accessSource: "none",
      subscriptionEndDate,
      promoEndDate,
      daysRemaining: null,
    }
  }

  // 6. Demande d'abonnement manuel refusée.
  if (manualRequest?.status === "rejected") {
    return {
      kind: "manual_rejected",
      title: "Demande refusée",
      message: "Votre précédente demande d'abonnement a été refusée. Vous pouvez soumettre une nouvelle demande en cliquant sur le bouton ci-dessous.",
      hasAccess: false,
      accessSource: "none",
      subscriptionEndDate,
      promoEndDate,
      daysRemaining: null,
    }
  }

  // 7. Aucun abonnement payant ni accès promotionnel dans l'historique.
  return {
    kind: "none",
    title: "Aucun abonnement souscrit",
    message:
      "Vous n'avez encore souscrit aucun abonnement payant et ne bénéficiez pas d'un accès promotionnel. Souscrivez un abonnement pour accéder à votre dashboard vendeur.",
    hasAccess: false,
    accessSource: "none",
    subscriptionEndDate,
    promoEndDate,
    daysRemaining: null,
  }
}
