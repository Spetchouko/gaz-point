import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { vendorSubscription } from "@/db/schema"
import { eq } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import {
  VENDOR_SUBSCRIPTION_DURATION_DAYS,
  reconcileVendorSubscriptionPayment,
} from "@/lib/vendor-subscription"

export const dynamic = "force-dynamic"

/**
 * Vérification d'un paiement d'abonnement au retour du navigateur.
 *
 * Le navigateur ne fait JAMAIS foi : cette route re-vérifie la transaction
 * auprès de l'API CamPay et n'active l'abonnement que si CamPay confirme un
 * paiement réussi (montant, devise et environnement concordants).
 *
 * Issues possibles (champ `outcome`) :
 * - "confirmed" : paiement vérifié, abonnement activé/prolongé ;
 * - "pending"   : confirmation toujours en cours côté CamPay ;
 * - "failed"    : paiement échoué ou annulé ;
 * - "mismatch" / "error" : confirmation refusée (aucune activation).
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

    // Vérification serveur : transaction appartenant au vendeur connecté +
    // contrôle authentique auprès de l'API CamPay.
    const result = await reconcileVendorSubscriptionPayment(reference, { vendorId: user.id })

    if (result.outcome === "not_found") {
      return NextResponse.json({ error: "Transaction introuvable" }, { status: 404 })
    }

    // État courant de l'abonnement (pour l'affichage).
    const [sub] = await db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, user.id))
      .limit(1)

    const now = new Date()
    const periodEnd = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null

    let status: "active" | "inactive" | "past_due" | "cancelled" | "missing" = (sub?.status ??
      "missing") as "active" | "inactive" | "past_due" | "cancelled" | "missing"
    if (status === "active" && periodEnd && periodEnd <= now) {
      status = "past_due"
    }

    const daysRemaining = periodEnd
      ? Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      : null

    return NextResponse.json({
      outcome: result.outcome,
      reference: result.reference ?? reference,
      subscription: sub
        ? {
            status,
            currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
            currentPeriodEnd: periodEnd?.toISOString() ?? null,
            paidAt: sub.lastPaymentAt?.toISOString() ?? null,
            daysRemaining,
            amount: sub.amount,
            currency: sub.currency,
            durationDays: VENDOR_SUBSCRIPTION_DURATION_DAYS,
          }
        : null,
    })
  } catch (err) {
    console.error("[vendor/subscription/verify] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
