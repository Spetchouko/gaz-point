import { NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { getManualSubscriptionRequestById, getManualSubscriptionEvents } from "@/lib/manual-subscription"

export const dynamic = "force-dynamic"

/**
 * GET /api/admin/subscriptions/manual/[id] - Détail d'une demande avec événements.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { id } = await params

    const [requestData, events] = await Promise.all([
      getManualSubscriptionRequestById(id),
      getManualSubscriptionEvents(id),
    ])

    if (!requestData) {
      return NextResponse.json({ error: "Demande introuvable" }, { status: 404 })
    }

    return NextResponse.json({
      request: {
        ...requestData,
        submittedAt: requestData.submittedAt.toISOString(),
        reviewedAt: requestData.reviewedAt?.toISOString() ?? null,
        paymentDateTime: requestData.paymentDateTime?.toISOString() ?? null,
        whatsappRedirectedAt: requestData.whatsappRedirectedAt?.toISOString() ?? null,
        whatsappSendDeclaredAt: requestData.whatsappSendDeclaredAt?.toISOString() ?? null,
        adminConfirmedReceiptAt: requestData.adminConfirmedReceiptAt?.toISOString() ?? null,
        additionalInfoRequestedAt: requestData.additionalInfoRequestedAt?.toISOString() ?? null,
      },
      events: events.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
      })),
    })
  } catch (err) {
    console.error("[admin/subscriptions/manual/[id]] GET error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
