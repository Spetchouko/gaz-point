import { db } from "@/db"
import { vendorSubscription, vendorPromoAccess } from "@/db/schema"
import { eq, and } from "drizzle-orm"

export type VendorAccessSource = "subscription" | "promo" | "none"

export type VendorAccessStatus =
  | "allowed" // abonnement actif OU promo actif
  | "subscription_none" // aucun abonnement, aucun promo
  | "subscription_expired" // abonnement actif mais période dépassée
  | "subscription_past_due" // abonnement en retard
  | "subscription_cancelled" // abonnement annulé
  | "promo_expired" // promo existe mais période dépassée
  | "promo_revoked" // promo révoquée/suspendue
  | "none" // aucun droit

interface VendorAccessSubscription {
  status: string | null
  currentPeriodEnd: Date | null
  isActive: boolean
}

interface VendorAccessPromo {
  id: string
  status: string | null
  periodEnd: Date | null
  isActive: boolean
  durationDays: number | null
}

export interface VendorAccessResult {
  hasAccess: boolean
  accessSource: VendorAccessSource
  status: VendorAccessStatus
  subscription: VendorAccessSubscription | null
  promo: VendorAccessPromo | null
}

/**
 * Vérification centrale et unique des droits d'un vendeur.
 *
 * Un vendeur a accès (hasAccess = true) lorsque l'une des deux conditions
 * est satisfaite :
 *  1. Abonnement payé et valide (status=active + currentPeriodEnd dans le futur)
 *  2. Accès promotionnel actif accordé par un administrateur (status=active + periodEnd dans le futur)
 *
 * Les deux situations produisent exactement les mêmes autorisations.
 *
 * Cette fonction doit être la SEULE source de vérité pour les droits vendeur,
 * utilisée par les pages (layout), les API routes et les Server Actions.
 */
export async function checkVendorAccess(
  vendorId: string
): Promise<VendorAccessResult> {
  const now = new Date()

  // 1 & 2. Requêtes en parallèle : abonnement payé + accès promotionnel
  const [subRows, promoRows] = await Promise.all([
    db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, vendorId))
      .limit(1),
    db
      .select()
      .from(vendorPromoAccess)
      .where(
        and(
          eq(vendorPromoAccess.vendorId, vendorId),
          eq(vendorPromoAccess.status, "active")
        )
      )
      .orderBy(vendorPromoAccess.periodEnd)
      .limit(1),
  ])

  const sub = subRows[0]
  const promo = promoRows[0]

  const subPeriodEnd = sub?.currentPeriodEnd
    ? new Date(sub.currentPeriodEnd)
    : null
  const subActive =
    sub?.status === "active" && subPeriodEnd !== null && subPeriodEnd > now

  const promoPeriodEnd = promo?.periodEnd
    ? new Date(promo.periodEnd)
    : null
  const promoActive =
    promo !== null && promoPeriodEnd !== null && promoPeriodEnd > now

  const hasAccess = subActive || promoActive
  const accessSource: VendorAccessSource = subActive
    ? "subscription"
    : promoActive
      ? "promo"
      : "none"

  // Détermination du statut lisible
  let status: VendorAccessStatus
  if (hasAccess) {
    status = "allowed"
  } else if (sub && sub.status === "active" && subPeriodEnd && subPeriodEnd <= now) {
    status = "subscription_expired"
  } else if (sub && sub.status === "past_due") {
    status = "subscription_past_due"
  } else if (sub && sub.status === "cancelled") {
    status = "subscription_cancelled"
  } else if (sub && !subActive) {
    status = "subscription_none"
  } else if (promo && promo.status !== "active") {
    status = "promo_revoked"
  } else if (promo && promoPeriodEnd && promoPeriodEnd <= now) {
    status = "promo_expired"
  } else {
    status = "none"
  }

  return {
    hasAccess,
    accessSource,
    status,
    subscription: sub
      ? {
          status: sub.status,
          currentPeriodEnd: subPeriodEnd,
          isActive: subActive,
        }
      : null,
    promo: promo
      ? {
          id: promo.id,
          status: promo.status,
          periodEnd: promoPeriodEnd,
          isActive: promoActive,
          durationDays: promo.durationDays ?? null,
        }
      : null,
  }
}

/**
 * Vérifie qu'un vendeur a un accès actif (abonnement ou promo).
 * Retourne true si l'accès est autorisé, false sinon.
 * Utilisée pour les gardes rapides côté serveur.
 */
export async function hasVendorAccess(vendorId: string): Promise<boolean> {
  const result = await checkVendorAccess(vendorId)
  return result.hasAccess
}
