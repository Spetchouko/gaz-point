import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import {
  getAdminManualSubscriptionRequests,
  approveManualSubscriptionRequest,
  rejectManualSubscriptionRequest,
} from "@/lib/manual-subscription"

export const dynamic = "force-dynamic"

/**
 * GET - Liste les demandes d'abonnement manuel pour l'admin.
 * Query params: page, pageSize, status, search, operator, dateFrom, dateTo
 */
export async function GET(request: NextRequest) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10))
    const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") ?? "20", 10)))
    const statusFilter = searchParams.get("status") as "pending" | "approved" | "rejected" | "expired" | null
    const searchQuery = searchParams.get("search") || undefined
    const operatorFilter = searchParams.get("operator") as "MTN" | "ORANGE" | null
    const dateFrom = searchParams.get("dateFrom") ? new Date(searchParams.get("dateFrom")!) : undefined
    const dateTo = searchParams.get("dateTo") ? new Date(searchParams.get("dateTo")!) : undefined

    const { requests, total } = await getAdminManualSubscriptionRequests(
      page,
      pageSize,
      statusFilter ?? undefined,
      searchQuery,
      operatorFilter ?? undefined,
      dateFrom,
      dateTo
    )

    return NextResponse.json({
      requests: requests.map((r) => ({
        ...r,
        submittedAt: r.submittedAt.toISOString(),
        reviewedAt: r.reviewedAt?.toISOString() ?? null,
        paymentDateTime: r.paymentDateTime?.toISOString() ?? null,
        whatsappRedirectedAt: r.whatsappRedirectedAt?.toISOString() ?? null,
        whatsappSendDeclaredAt: r.whatsappSendDeclaredAt?.toISOString() ?? null,
        adminConfirmedReceiptAt: r.adminConfirmedReceiptAt?.toISOString() ?? null,
        additionalInfoRequestedAt: r.additionalInfoRequestedAt?.toISOString() ?? null,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    })
  } catch (err) {
    console.error("[admin/subscriptions/manual] GET error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

/**
 * POST - Actions sur une demande (valider / refuser).
 * Body: { requestId, action: "approve" | "reject", reason?: string }
 */
export async function POST(request: NextRequest) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const body = await request.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: "Corps invalide" }, { status: 400 })
    }

    const { requestId, action, reason } = body as {
      requestId: string
      action: "approve" | "reject"
      reason?: string
    }

    if (!requestId || !action) {
      return NextResponse.json({ error: "Paramètres manquants" }, { status: 400 })
    }

    const adminId = staff.user.id
    const adminName = staff.user.name ?? "Administrateur"

    if (action === "approve") {
      const result = await approveManualSubscriptionRequest(requestId, adminId, adminName)
      return NextResponse.json({ ok: true, message: "Demande validée avec succès", ...result })
    }

    if (action === "reject") {
      if (!reason || reason.trim().length === 0) {
        return NextResponse.json({ error: "Un motif de refus est obligatoire" }, { status: 400 })
      }
      await rejectManualSubscriptionRequest(requestId, adminId, adminName, reason.trim())
      return NextResponse.json({ ok: true, message: "Demande refusée" })
    }

    return NextResponse.json({ error: "Action invalide" }, { status: 400 })
  } catch (err) {
    console.error("[admin/subscriptions/manual] POST error:", err)
    const message = err instanceof Error ? err.message : "Erreur serveur"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
