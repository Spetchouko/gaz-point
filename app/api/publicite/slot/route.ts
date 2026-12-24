import { NextRequest, NextResponse } from "next/server"
import { getCachedAdCampaignsForSlot } from "@/lib/publicite"
import { isValidSlotId } from "@/lib/publicite-config"

/**
 * GET /api/publicite/slot?slot=GP-PUBLIC-01
 * Campagnes éligibles pour un emplacement GP-* (route publique).
 * Réponse mise en cache via unstable_cache + tag d'invalidation.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const slot = searchParams.get("slot")

    if (!slot) {
      return NextResponse.json({ error: "Paramètre 'slot' requis" }, { status: 400 })
    }
    if (!isValidSlotId(slot)) {
      return NextResponse.json({ error: "Slot publicitaire invalide" }, { status: 400 })
    }

    const publicites = await getCachedAdCampaignsForSlot(slot)
    return NextResponse.json(
      { publicites, slot },
      {
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
        },
      }
    )
  } catch (err) {
    console.error("[publicite/slot GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des publicités" },
      { status: 500 }
    )
  }
}
