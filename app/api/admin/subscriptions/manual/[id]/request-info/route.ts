import { NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { requestAdditionalInfo } from "@/lib/manual-subscription"
import { z } from "zod"

export const dynamic = "force-dynamic"

const RequestInfoSchema = z.object({
  note: z.string().trim().min(1, "Le motif est obligatoire"),
})

/**
 * POST /api/admin/subscriptions/manual/[id]/request-info - Demander infos complémentaires.
 * Body: { note: string }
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

    const body = await request.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: "Corps invalide" }, { status: 400 })
    }

    const parsed = RequestInfoSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.format() },
        { status: 400 }
      )
    }

    const adminId = staff.user.id
    const adminName = staff.user.name ?? "Administrateur"

    await requestAdditionalInfo(id, adminId, adminName, parsed.data.note)

    return NextResponse.json({ ok: true, message: "Demande d'informations envoyée" })
  } catch (err) {
    console.error("[admin/subscriptions/manual/[id]/request-info] error:", err)
    const message = err instanceof Error ? err.message : "Erreur serveur"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
