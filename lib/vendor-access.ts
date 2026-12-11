import { db } from "@/db"
import { vendorSubscription, vendorPromoAccess } from "@/db/schema"
import { eq, desc } from "drizzle-orm"
import {
  isPromoActiveAt,
  resolveVendorSubscriptionDisplay,
  type VendorSubscriptionDisplay,
} from "@/lib/vendor-subscription-display"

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
  currentPeriodStart: Date | null
  currentPeriodEnd: Date | null
  lastPaymentAt: Date | null
  amount: number
  currency: string
  isActive: boolean
}

interface VendorAccessPromo {
  id: string
  status: string | null
  periodStart: Date | null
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
  /**
   * Situation d'affichage déduite des données réelles (payant actif,
   * promotionnel actif, payant expiré, promotionnel expiré, aucun
   * abonnement). Voir `lib/vendor-subscription-display.ts`.
   */
  display: VendorSubscriptionDisplay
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
 * Le message éventuellement affiché est toujours dérivé de `display`,
 * jamais d'une valeur statique ou d'un ancien état côté client.
 */
export async function checkVendorAccess(
  vendorId: string
): Promise<VendorAccessResult> {
  const now = new Date()

  // 1 & 2. Requêtes en parallèle : abonnement payé + historique promo complet.
  // L'historique promo est lu en entier (tous statuts), trié par fin de
  // période décroissante : un ancien accès expiré ne doit jamais masquer
  // un accès encore valide, et le statut « promotionnel expiré » exige de
  // connaître l'existence même d'un historique.
  const [subRows, promoRows] = await Promise.all([
    db
      .select({
        status: vendorSubscription.status,
        currentPeriodStart: vendorSubscription.currentPeriodStart,
        currentPeriodEnd: vendorSubscription.currentPeriodEnd,
        lastPaymentAt: vendorSubscription.lastPaymentAt,
        amount: vendorSubscription.amount,
        currency: vendorSubscription.currency,
      })
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, vendorId))
      .limit(1),
    db
      .select({
        id: vendorPromoAccess.id,
        status: vendorPromoAccess.status,
        periodStart: vendorPromoAccess.periodStart,
        periodEnd: vendorPromoAccess.periodEnd,
        durationDays: vendorPromoAccess.durationDays,
      })
      .from(vendorPromoAccess)
      .where(eq(vendorPromoAccess.vendorId, vendorId))
      .orderBy(desc(vendorPromoAccess.periodEnd))
      .limit(50),
  ])

  const sub = subRows[0]
  const promos = promoRows

  const display = resolveVendorSubscriptionDisplay({
    subscription: sub ?? null,
    promos,
    now,
  })

  // Promo représentative pour les consommateurs existants : l'accès actif
  // s'il existe, sinon le plus récent par date de fin (déjà trié).
  const activePromo = promos.find((promo) => isPromoActiveAt(promo, now))
  const chosenPromo = activePromo ?? promos[0]

  // Détermination du statut lisible (compatibilité avec les consommateurs
  // existants), toujours dérivée de la situation réelle résolue ci-dessus.
  let status: VendorAccessStatus
  if (display.hasAccess) {
    status = "allowed"
  } else if (display.kind === "paid_expired") {
    if (sub?.status === "cancelled") {
      status = "subscription_cancelled"
    } else if (sub?.status === "past_due") {
      status = "subscription_past_due"
    } else {
      status = "subscription_expired"
    }
  } else if (display.kind === "promo_expired") {
    status =
      chosenPromo?.status === "revoked" ? "promo_revoked" : "promo_expired"
  } else if (sub) {
    status = "subscription_none"
  } else {
    status = "none"
  }

  return {
    hasAccess: display.hasAccess,
    accessSource: display.accessSource,
    status,
    subscription: sub
      ? {
          status: sub.status,
          currentPeriodStart: sub.currentPeriodStart
            ? new Date(sub.currentPeriodStart)
            : null,
          currentPeriodEnd: sub.currentPeriodEnd
            ? new Date(sub.currentPeriodEnd)
            : null,
          lastPaymentAt: sub.lastPaymentAt ? new Date(sub.lastPaymentAt) : null,
          amount: sub.amount,
          currency: sub.currency,
          isActive: display.kind === "paid_active",
        }
      : null,
    promo: chosenPromo
      ? {
          id: chosenPromo.id,
          status: chosenPromo.status,
          periodStart: chosenPromo.periodStart
            ? new Date(chosenPromo.periodStart)
            : null,
          periodEnd: chosenPromo.periodEnd
            ? new Date(chosenPromo.periodEnd)
            : null,
          isActive: isPromoActiveAt(chosenPromo, now),
          durationDays: chosenPromo.durationDays ?? null,
        }
      : null,
    display,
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
