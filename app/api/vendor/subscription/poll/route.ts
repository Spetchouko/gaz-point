import { NextRequest, NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { reconcileVendorSubscriptionPayment } from "@/lib/vendor-subscription"

export const dynamic = "force-dynamic"

/**
 * GET /api/vendor/subscription/poll?ref=xxx
 *
 * Polling du statut de paiement pour la collecte directe Mobile Money.
 *
 * - Vérifie la transaction auprès de CamPay (source de vérité).
 * - Active l'abonnement si paiement confirmé (idempotent).
 * - Retourne le statut pour le frontend (polling jusqu'à confirmation/échec).
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    const reference = req.nextUrl.searchParams.get("ref")?.trim()
    if (!reference) {
      return NextResponse.json({ error: "Référence de paiement manquante" }, { status: 400 })
    }

    // Vérification serveur : transaction appartenant au vendeur + contrôle CamPay
    const result = await reconcileVendorSubscriptionPayment(reference, { vendorId: user.id })

    if (result.outcome === "not_found") {
      return NextResponse.json({ error: "Transaction introuvable" }, { status: 404 })
    }

    // Mapper les outcomes vers des statuts frontend-friendly
    let status: "pending" | "processing" | "success" | "failed" | "error"
    switch (result.outcome) {
      case "confirmed":
        status = "success"
        break
      case "pending":
        status = "pending"
        break
      case "failed":
        status = "failed"
        break
      case "mismatch":
      case "error":
      default:
        status = "error"
        break
    }

    // État courant de l'abonnement
    const { db } = await import("@/db")
    const { vendorSubscription } = await import("@/db/schema")
    const { eq } = await import("drizzle-orm")

    const [sub] = await db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, user.id))
      .limit(1)

    const now = new Date()
    const periodEnd = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null

    let subStatus: "active" | "inactive" | "past_due" | "cancelled" | "missing" = (sub?.status ??
      "missing") as "active" | "inactive" | "past_due" | "cancelled" | "missing"
    if (subStatus === "active" && periodEnd && periodEnd <= now) {
      subStatus = "past_due"
    }

    const daysRemaining = periodEnd
      ? Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      : null

    return NextResponse.json({
      status,
      outcome: result.outcome,
      reference: result.reference ?? reference,
      subscription: sub
        ? {
            status: subStatus,
            currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
            currentPeriodEnd: periodEnd?.toISOString() ?? null,
            paidAt: sub.lastPaymentAt?.toISOString() ?? null,
            daysRemaining,
            amount: sub.amount,
            currency: sub.currency,
            durationDays: 30,
          }
        : null,
    })
  } catch (err) {
    console.error("[vendor/subscription/poll] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}