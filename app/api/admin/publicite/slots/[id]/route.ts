import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requireModuleApi } from "@/lib/session"
import { updateAdSlot } from "@/lib/publicite-admin"
import { invalidatePubliciteCache } from "@/lib/publicite"

const updateSlotSchema = z.object({
  label: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).optional().nullable(),
  isActive: z.boolean().optional(),
})

export const dynamic = "force-dynamic"

/** PATCH /api/admin/publicite/slots/[id] — modification d'un emplacement. */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 })
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 })
    }

    const parsed = updateSlotSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      )
    }

    const updated = await updateAdSlot(id, parsed.data)
    if (!updated) {
      return NextResponse.json({ error: "Emplacement introuvable" }, { status: 404 })
    }

    await invalidatePubliciteCache()

    return NextResponse.json({
      ok: true,
      message: "Emplacement mis à jour",
      slot: updated,
    })
  } catch (err) {
    console.error("[admin/publicite/slots/[id] PATCH] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la modification de l'emplacement" },
      { status: 500 }
    )
  }
}
