import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { getDefaultManualSubscriptionConfig } from "@/lib/manual-subscription"

export const dynamic = "force-dynamic"

const NO_STORE_HEADERS = { "Cache-Control": "no-store" }

/**
 * Retourne la configuration du paiement manuel pour le vendeur connecté.
 * Utilisée par la modale de paiement manuel.
 */
export async function GET() {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json(
        { error: "Non authentifié" },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }
    const { user: currentUser, role } = auth
    if (role !== "vendor") {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 403, headers: NO_STORE_HEADERS }
      )
    }

    const config = getDefaultManualSubscriptionConfig()

    return NextResponse.json(config, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error("[vendor/subscription/manual/config] error:", err)
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}