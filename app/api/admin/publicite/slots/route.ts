import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { getAdSlots } from "@/lib/publicite-admin"

export const dynamic = "force-dynamic"

/** GET /api/admin/publicite/slots — registre des emplacements. */
export async function GET() {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const slots = await getAdSlots()
    return NextResponse.json({ slots })
  } catch (err) {
    console.error("[admin/publicite/slots] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des emplacements" },
      { status: 500 }
    )
  }
}
