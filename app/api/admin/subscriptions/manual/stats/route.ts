import { NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { getAdminManualSubscriptionStats } from "@/lib/manual-subscription"

export const dynamic = "force-dynamic"

/**
 * GET /api/admin/subscriptions/manual/stats - Statistiques des demandes.
 */
export async function GET() {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const stats = await getAdminManualSubscriptionStats()
    return NextResponse.json(stats)
  } catch (err) {
    console.error("[admin/subscriptions/manual/stats] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
