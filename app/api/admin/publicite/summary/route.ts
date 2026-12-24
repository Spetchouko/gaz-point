import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { getPubliciteSummary } from "@/lib/publicite-admin"

export const dynamic = "force-dynamic"

/** GET /api/admin/publicite/summary — compteurs agrégés pour l'onglet Accueil. */
export async function GET() {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const summary = await getPubliciteSummary()
    return NextResponse.json(summary)
  } catch (err) {
    console.error("[admin/publicite/summary] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération du résumé publicitaire" },
      { status: 500 }
    )
  }
}
