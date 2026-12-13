import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { recordWhatsAppSendDeclared } from "@/lib/manual-subscription"
import { z } from "zod"

export const dynamic = "force-dynamic"

const WhatsAppSendDeclaredSchema = z.object({
  requestId: z.string().min(1, "ID de demande requis"),
})

/**
 * Enregistre la déclaration d'envoi WhatsApp par le vendeur.
 * Le vendeur déclare avoir envoyé le message WhatsApp à l'admin.
 * L'admin doit ensuite confirmer manuellement la réception.
 * Body: { requestId: string }
 */
export async function POST(request: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    const body = await request.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: "Corps invalide" }, { status: 400 })
    }

    const parsed = WhatsAppSendDeclaredSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.format() },
        { status: 400 }
      )
    }

    const { requestId } = parsed.data

    await recordWhatsAppSendDeclared(requestId, currentUser.id, currentUser.name)

    return NextResponse.json({ ok: true, message: "Déclaration d'envoi WhatsApp enregistrée" })
  } catch (err) {
    console.error("[vendor/subscription/manual/whatsapp-send-declared] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de l'enregistrement"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
