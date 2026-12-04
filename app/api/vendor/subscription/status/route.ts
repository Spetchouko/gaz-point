import { NextResponse } from "next/server"
import { db } from "@/db"
import { vendorSubscription, vendorPromoAccess } from "@/db/schema"
import { eq, and } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import {
  VENDOR_SUBSCRIPTION_CURRENCY,
  VENDOR_SUBSCRIPTION_DURATION_DAYS,
  getVendorSubscriptionAmount,
} from "@/lib/vendor-subscription"

export async function GET() {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    const [sub] = await db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, user.id))
      .limit(1)

    // Accès promotionnel actif (non expiré)
    const now = new Date()
    const [promo] = await db
      .select({
        periodEnd: vendorPromoAccess.periodEnd,
        status: vendorPromoAccess.status,
        durationDays: vendorPromoAccess.durationDays,
      })
      .from(vendorPromoAccess)
      .where(
        and(
          eq(vendorPromoAccess.vendorId, user.id),
          eq(vendorPromoAccess.status, "active")
        )
      )
      .orderBy(vendorPromoAccess.periodEnd)
      .limit(1)

    const promoPeriodEnd = promo?.periodEnd ? new Date(promo.periodEnd) : null
    const promoActive = promo !== null && promoPeriodEnd !== null && promoPeriodEnd > now

    const hasAccess = (sub?.status === "active" && promoPeriodEnd !== null && promoPeriodEnd > now) || promoActive

    if (!sub) {
      return NextResponse.json({
        hasAccess: promoActive,
        accessSource: promoActive ? "promo" : "none",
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
        promo: promoActive
          ? {
              status: promo.status,
              periodEnd: promo.periodEnd?.toISOString() ?? null,
              durationDays: promo.durationDays,
              daysRemaining: promoPeriodEnd
                ? Math.ceil((promoPeriodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
                : null,
            }
          : null,
      })
    }

    const periodEnd = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null
    const daysRemaining = periodEnd ? Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null

    // `vendorSubscription.status` est une colonne `text` (type `string`) :
    // on resserre explicitement vers le jeu de valeurs attendu par la route.
    let status: "active" | "inactive" | "past_due" | "cancelled" = sub.status as
      | "active"
      | "inactive"
      | "past_due"
      | "cancelled"
    if (status === "active" && periodEnd && periodEnd <= now) {
      status = "past_due"
    }

    return NextResponse.json({
      hasAccess,
      accessSource: (sub?.status === "active" && periodEnd && periodEnd > now) ? "subscription" : promoActive ? "promo" : "none",
      subscription: {
        status,
        currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
        currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
        paidAt: sub.lastPaymentAt?.toISOString() ?? null,
        daysRemaining,
        amount: sub.amount,
        currency: sub.currency,
        durationDays: VENDOR_SUBSCRIPTION_DURATION_DAYS,
      },
      promo: promoActive
        ? {
            status: promo.status,
            periodEnd: promo.periodEnd?.toISOString() ?? null,
            durationDays: promo.durationDays,
            daysRemaining: promoPeriodEnd
              ? Math.ceil((promoPeriodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
              : null,
          }
        : null,
    })
  } catch (err) {
    console.error("[vendor/subscription/status] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}