import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { recordWhatsAppRedirect } from "@/lib/manual-subscription"
import { z } from "zod"

export const dynamic = "force-dynamic"

const WhatsAppRedirectSchema = z.object({
  requestId: z.string().min(1, "ID de demande requis"),
})

/**
 * Enregistre l'événement de redirection vers WhatsApp.
 * Doit être appelé par le vendeur après avoir ouvert le lien wa.me.
 * L'ouverture de WhatsApp n'est PAS considérée comme une preuve d'envoi.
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

    const parsed = WhatsAppRedirectSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.format() },
        { status: 400 }
      )
    }

    const { requestId } = parsed.data

    await recordWhatsAppRedirect(requestId, currentUser.id, currentUser.name)

    return NextResponse.json({ ok: true, message: "Redirection WhatsApp enregistrée" })
  } catch (err) {
    console.error("[vendor/subscription/manual/whatsapp-redirect] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de l'enregistrement"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
