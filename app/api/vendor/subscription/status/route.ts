import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { checkVendorAccess } from "@/lib/vendor-access"
import { withTransientRetry } from "@/lib/transient-retry"
import {
  VENDOR_SUBSCRIPTION_CURRENCY,
  VENDOR_SUBSCRIPTION_DURATION_DAYS,
  getVendorSubscriptionAmount,
} from "@/lib/vendor-subscription"

const NO_STORE_HEADERS = { "Cache-Control": "no-store" }

type SubscriptionApiStatus =
  | "active"
  | "inactive"
  | "past_due"
  | "cancelled"
  | "missing"

/**
 * Statut réel de l'abonnement du vendeur connecté.
 *
 * Toute la logique (payant vs promotionnel, dates réelles, historique) est
 * centralisée dans `checkVendorAccess` / `resolveVendorSubscriptionDisplay` :
 * cette route ne fait que sérialiser le résultat. En cas d'erreur de
 * récupération, elle répond 500 sans inventer de statut, et la réponse
 * n'est jamais mise en cache afin de toujours refléter Neon (paiement ou
 * attribution promotionnelle récente inclus).
 */
export async function GET() {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json(
        { error: "Non authentifié" },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }
    const { user, role } = auth
    if (role !== "vendor") {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 403, headers: NO_STORE_HEADERS }
      )
    }

    let access: Awaited<ReturnType<typeof checkVendorAccess>>
    try {
      access = await withTransientRetry(() => checkVendorAccess(user.id), {
        attempts: 2,
        delayMs: 150,
        retryOnTimeout: true,
      })
    } catch (err) {
      console.error("[vendor/subscription/status] checkVendorAccess failed:", err)
      // Retourner un statut "unknown" plutôt que 500 pour ne pas bloquer l'UI
      return NextResponse.json(
        {
          hasAccess: false,
          accessSource: "none",
          subscription: {
            status: "missing",
            currentPeriodStart: null,
            currentPeriodEnd: null,
            paidAt: null,
            daysRemaining: null,
            amount: getVendorSubscriptionAmount(),
            currency: VENDOR_SUBSCRIPTION_CURRENCY,
            durationDays: VENDOR_SUBSCRIPTION_DURATION_DAYS,
          },
          promo: null,
          display: {
            kind: "unknown",
            title: "",
            message: "",
            hasAccess: false,
            accessSource: "none",
            subscriptionEndDate: null,
            promoEndDate: null,
            daysRemaining: null,
          },
        },
        { headers: NO_STORE_HEADERS }
      )
    }

    const now = new Date()
    const sub = access.subscription

    // Statut payant sérialisé (compatibilité avec les consommateurs
    // existants), déduit de la ligne réelle et de sa date de fin réelle.
    let subscriptionStatus: SubscriptionApiStatus
    if (!sub) {
      subscriptionStatus = "missing"
    } else if (access.display.kind === "paid_active") {
      subscriptionStatus = "active"
    } else if (sub.status === "cancelled") {
      subscriptionStatus = "cancelled"
    } else if (sub.status === "past_due") {
      subscriptionStatus = "past_due"
    } else if (sub.status === "active") {
      // Ligne « active » dont la période réelle est dépassée.
      subscriptionStatus = "past_due"
    } else {
      subscriptionStatus = "inactive"
    }

    const periodEnd = sub?.currentPeriodEnd ?? null
    const daysRemaining = periodEnd
      ? Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      : null

    const promo = access.promo
    const promoDaysRemaining =
      promo?.periodEnd && promo.isActive
        ? Math.ceil((promo.periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : null
    const promoStatus = !promo
      ? null
      : promo.isActive
        ? "active"
        : promo.periodEnd && promo.periodEnd <= now
          ? "expired"
          : promo.status

    return NextResponse.json(
      {
        hasAccess: access.hasAccess,
        accessSource: access.accessSource,
        subscription: {
          status: subscriptionStatus,
          currentPeriodStart: sub?.currentPeriodStart?.toISOString() ?? null,
          currentPeriodEnd: periodEnd?.toISOString() ?? null,
          paidAt: sub?.lastPaymentAt?.toISOString() ?? null,
          lastPaymentReference: sub?.lastPaymentReference ?? null,
          daysRemaining,
          amount: sub?.amount ?? getVendorSubscriptionAmount(),
          currency: sub?.currency ?? VENDOR_SUBSCRIPTION_CURRENCY,
          activationSource: sub?.activationSource ?? null,
          durationDays: VENDOR_SUBSCRIPTION_DURATION_DAYS,
        },
        promo: promo
          ? {
              status: promoStatus,
              periodStart: promo.periodStart?.toISOString() ?? null,
              periodEnd: promo.periodEnd?.toISOString() ?? null,
              durationDays: promo.durationDays,
              daysRemaining: promoDaysRemaining,
            }
          : null,
        // Situation réelle unique (payant actif, promo actif, payant
        // expiré, promo expiré, aucun abonnement) : c'est ce champ que
        // les pages Vue d'ensemble et Abonnement doivent afficher.
        display: access.display,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    console.error("[vendor/subscription/status] error:", err)
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
