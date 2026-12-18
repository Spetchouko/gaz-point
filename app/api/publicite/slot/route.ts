import { NextRequest, NextResponse } from "next/server"
import { getCachedPublicitesForSlot } from "@/lib/publicite"

/**
 * GET /api/publicite/slot?slot=<slot>
 * Récupère les publicités actives d'un emplacement donné.
 * Route publique (pas d'auth requise), utilisée par le bandeau publicitaire.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const slot = searchParams.get("slot")

    if (!slot) {
      return NextResponse.json(
        { error: "Paramètre 'slot' requis" },
        { status: 400 }
      )
    }

    const ads = await getCachedPublicitesForSlot(slot)

    return NextResponse.json({ publicites: ads, slot })
  } catch (err) {
    console.error("[publicite/slot GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des publicités" },
      { status: 500 }
    )
  }
}
