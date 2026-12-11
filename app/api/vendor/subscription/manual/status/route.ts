import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { getPendingManualSubscriptionRequest, getManualSubscriptionRequestHistory } from "@/lib/manual-subscription"

export const dynamic = "force-dynamic"

const NO_STORE_HEADERS = { "Cache-Control": "no-store" }

/**
 * Récupère le statut de la demande d'abonnement manuel du vendeur connecté.
 * Retourne la demande en cours (pending) et l'historique.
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
    const { user: currentUser, role } = auth
    if (role !== "vendor") {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 403, headers: NO_STORE_HEADERS }
      )
    }

    const [pendingRequest, history] = await Promise.all([
      getPendingManualSubscriptionRequest(currentUser.id),
      getManualSubscriptionRequestHistory(currentUser.id),
    ])

    return NextResponse.json(
      {
        pendingRequest: pendingRequest
          ? {
              id: pendingRequest.id,
              status: pendingRequest.status,
              submittedAt: pendingRequest.submittedAt.toISOString(),
              amount: pendingRequest.amount,
              currency: pendingRequest.currency,
              durationDays: pendingRequest.durationDays,
              mobileMoneyNumber: pendingRequest.mobileMoneyNumber,
              mobileMoneyOperator: pendingRequest.mobileMoneyOperator,
              beneficiaryName: pendingRequest.beneficiaryName,
              whatsappNumber: pendingRequest.whatsappNumber,
            }
          : null,
        history: history.map((r) => ({
          id: r.id,
          status: r.status,
          submittedAt: r.submittedAt.toISOString(),
          reviewedAt: r.reviewedAt?.toISOString() ?? null,
          amount: r.amount,
          currency: r.currency,
          durationDays: r.durationDays,
          rejectionReason: r.rejectionReason,
        })),
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    console.error("[vendor/subscription/manual/status] error:", err)
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}