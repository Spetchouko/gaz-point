import { NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { confirmReceipt } from "@/lib/manual-subscription"

export const dynamic = "force-dynamic"

/**
 * POST /api/admin/subscriptions/manual/[id]/confirm-receipt - Confirmer réception WhatsApp.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { id } = await params

    const adminId = staff.user.id
    const adminName = staff.user.name ?? "Administrateur"

    await confirmReceipt(id, adminId, adminName)

    return NextResponse.json({ ok: true, message: "Réception WhatsApp confirmée" })
  } catch (err) {
    console.error("[admin/subscriptions/manual/[id]/confirm-receipt] error:", err)
    const message = err instanceof Error ? err.message : "Erreur serveur"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
