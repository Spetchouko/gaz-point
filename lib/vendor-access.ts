import { db } from "@/db"
import { user, vendorSubscription, vendorPromoAccess, manualSubscriptionRequest } from "@/db/schema"
import { and, desc, eq, gt } from "drizzle-orm"
import {
  UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY,
  isPromoActiveAt,
  resolveVendorSubscriptionDisplay,
  type VendorSubscriptionDisplay,
} from "@/lib/vendor-subscription-display"
import { withTransientRetry } from "@/lib/transient-retry"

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
  lastPaymentReference: string | null
  amount: number
  currency: string
  activationSource: string | null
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

  try {
    return await checkVendorAccessInner(vendorId, now)
  } catch (err) {
    // Filet de sécurité ultime : aucune exception ne doit remonter depuis
    // checkVendorAccess. En cas d'erreur imprévue (schéma, sérialisation, etc.),
    // on retourne un état dégradé « aucun abonnement » plutôt que de faire
    // planter le layout vendeur ou de retourner un statut « unknown » qui
    // bloquerait l'UI.
    console.error("[vendor-access] checkVendorAccess unexpected error:", err instanceof Error ? err.message : err)
    return {
      hasAccess: false,
      accessSource: "none",
      status: "none",
      subscription: null,
      promo: null,
      display: {
        kind: "none",
        title: "Statut d'abonnement",
        message: "Impossible de récupérer votre statut d'abonnement pour le moment. Réessayez dans un instant.",
        hasAccess: false,
        accessSource: "none",
        subscriptionEndDate: null,
        promoEndDate: null,
        daysRemaining: null,
      },
    }
  }
}

/**
 * Cœur de checkVendorAccess, extrait pour pouvoir être enveloppé dans un
 * try/catch de sécurité sans alourdir la lecture de la logique métier.
 */
async function checkVendorAccessInner(
  vendorId: string,
  now: Date
): Promise<VendorAccessResult> {

  // 1, 2 & 3. Requêtes en parallèle : abonnement payé + historique promo + demande manuelle.
  // Chaque requête est isolée par try/catch : si une table manque ou qu'une colonne
  // est absente de la base (schéma non à jour), l'erreur ne doit pas faire échouer
  // tout le contrôle d'accès ni crasher le layout vendeur.
  const [subRows, promoRows, manualRequestRows] = await Promise.all([
    (async () => {
      try {
        return await db
          .select({
            status: vendorSubscription.status,
            currentPeriodStart: vendorSubscription.currentPeriodStart,
            currentPeriodEnd: vendorSubscription.currentPeriodEnd,
            lastPaymentAt: vendorSubscription.lastPaymentAt,
            lastPaymentReference: vendorSubscription.lastPaymentReference,
            amount: vendorSubscription.amount,
            currency: vendorSubscription.currency,
            activationSource: vendorSubscription.activationSource,
          })
          .from(vendorSubscription)
          .where(eq(vendorSubscription.vendorId, vendorId))
          .limit(1)
      } catch (err) {
        console.warn(
          "[vendor-access] vendorSubscription query failed:",
          err instanceof Error ? err.message : err
        )
        return []
      }
    })(),
    (async () => {
      try {
        return await db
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
          .limit(50)
      } catch (err) {
        console.warn(
          "[vendor-access] vendorPromoAccess query failed:",
          err instanceof Error ? err.message : err
        )
        return []
      }
    })(),
    (async () => {
      try {
        return await db
          .select({
            status: manualSubscriptionRequest.status,
            submittedAt: manualSubscriptionRequest.submittedAt,
            amount: manualSubscriptionRequest.amount,
          })
          .from(manualSubscriptionRequest)
          .where(
            and(
              eq(manualSubscriptionRequest.vendorId, vendorId),
              eq(manualSubscriptionRequest.status, "pending")
            )
          )
          .limit(1)
      } catch (err) {
        // Table absente, colonne manquante, ou erreur de schéma : on logue et on continue
        // sans bloquer l'accès vendeur (abonnement payant et promo restent fonctionnels).
        console.warn("[vendor-access] manualSubscriptionRequest query failed:", err instanceof Error ? err.message : err)
        return []
      }
    })(),
  ])

  const sub = subRows[0]
  const promos = promoRows
  const manualRequest = manualRequestRows[0] ?? null

  const display = resolveVendorSubscriptionDisplay({
    subscription: sub ?? null,
    promos,
    manualRequest: manualRequest
      ? {
          status: manualRequest.status as "pending" | "rejected",
          submittedAt: new Date(manualRequest.submittedAt),
          amount: manualRequest.amount,
        }
      : null,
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
  } else if (display.kind === "manual_pending") {
    status = "subscription_none"
  } else if (display.kind === "manual_rejected") {
    status = "subscription_none"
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
          lastPaymentReference: sub.lastPaymentReference ?? null,
          amount: sub.amount,
          currency: sub.currency,
          activationSource: sub.activationSource ?? null,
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

export type VendorShellSubscriptionStatus =
  | "active"
  | "inactive"
  | "past_due"
  | "cancelled"
  | "missing"

export type VendorShellPromoStatus = "active" | "revoked" | "expired" | "none"

/**
 * Props d'accès du shell vendeur, dérivées de la situation réelle résolue
 * par `checkVendorAccess` (`access.display.kind`), jamais des statuts bruts
 * en base : une ligne « active » dont la période est dépassée ne doit pas
 * rester « active » côté shell, et un accès promotionnel actif doit
 * produire exactement les mêmes props d'ouverture qu'un abonnement payant
 * actif (seule `accessSource`/`subscriptionDisplay` distingue la source).
 *
 * Source unique pour TOUS les layouts qui rendent le shell vendeur
 * (vendeur, (vendor), avis, dépôt) : aucun layout ne doit redériver ces
 * props à la main, sous peine de sidebar verrouillée sur certaines pages
 * alors que les autres sont débloquées.
 *
 * En erreur de lecture (Neon injoignable), retourne le statut `unknown`
 * côté affichage et aucun accès : le vendeur pourra réessayer en
 * rafraîchissant, sans qu'aucun message d'abonnement inventé ne soit montré.
 */
export interface VendorShellAccessProps {
  subscriptionStatus: VendorShellSubscriptionStatus
  subscriptionEndDate: string | null
  promoStatus: VendorShellPromoStatus
  promoEndDate: string | null
  accessSource: VendorAccessSource
  subscriptionDisplay: VendorSubscriptionDisplay
}

export async function getVendorShellAccessProps(
  vendorId: string,
  logLabel = "vendor/layout"
): Promise<VendorShellAccessProps> {
  let access: VendorAccessResult
  try {
    access = await withTransientRetry(() => checkVendorAccess(vendorId), {
      attempts: 2,
      delayMs: 150,
      retryOnTimeout: true,
    })
  } catch (err) {
    console.error(`[${logLabel}] Vérification des droits injoignable:`, err)
    access = {
      hasAccess: false,
      accessSource: "none",
      status: "none",
      subscription: null,
      promo: null,
      display: UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY,
    }
  }

  const subscriptionStatus: VendorShellSubscriptionStatus =
    access.display.kind === "paid_active"
      ? "active"
      : access.display.kind === "paid_expired"
        ? access.subscription?.status === "cancelled"
          ? "cancelled"
          : access.subscription?.status === "past_due"
            ? "past_due"
            : "inactive"
        : "missing"

  const promoStatus: VendorShellPromoStatus =
    access.display.kind === "promo_active"
      ? "active"
      : access.display.kind === "promo_expired"
        ? access.promo?.status === "revoked"
          ? "revoked"
          : "expired"
        : "none"

  return {
    subscriptionStatus,
    subscriptionEndDate: access.display.subscriptionEndDate,
    promoStatus,
    promoEndDate: access.display.promoEndDate,
    accessSource: access.display.accessSource,
    subscriptionDisplay: access.display,
  }
}

/**
 * Récupère l'ensemble des identifiants de vendeurs qui ont actuellement un
 * accès valide (abonnement payant actif OU accès promotionnel actif) ET un
 * compte utilisateur actif (non suspendu).
 *
 * Utilisé par la recherche publique pour ne jamais afficher les
 * disponibilités de vendeurs suspendus ou sans abonnement valide.
 *
 * Les deux requêtes s'exécutent en parallèle. Le jeu retourné est vide quand
 * aucun vendeur ne remplit les conditions, ce qui masque toutes les
 * disponibilités côté public (sécurité par défaut).
 */
export async function getActiveVendorIds(): Promise<Set<string>> {
  const now = new Date()

  const [subRows, promoRows] = await Promise.all([
    db
      .select({ vendorId: vendorSubscription.vendorId })
      .from(vendorSubscription)
      .innerJoin(user, eq(vendorSubscription.vendorId, user.id))
      .where(
        and(
          eq(vendorSubscription.status, "active"),
          gt(vendorSubscription.currentPeriodEnd, now),
          eq(user.isActive, true),
          eq(user.role, "vendor")
        )
      ),
    db
      .select({ vendorId: vendorPromoAccess.vendorId })
      .from(vendorPromoAccess)
      .innerJoin(user, eq(vendorPromoAccess.vendorId, user.id))
      .where(
        and(
          eq(vendorPromoAccess.status, "active"),
          gt(vendorPromoAccess.periodEnd, now),
          eq(user.isActive, true),
          eq(user.role, "vendor")
        )
      ),
  ])

  const activeVendorIds = new Set<string>()
  for (const row of subRows) activeVendorIds.add(row.vendorId)
  for (const row of promoRows) activeVendorIds.add(row.vendorId)

  return activeVendorIds
}
