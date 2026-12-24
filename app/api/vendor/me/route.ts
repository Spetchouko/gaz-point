import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"

export const dynamic = "force-dynamic"

const NO_STORE_HEADERS = { "Cache-Control": "no-store" }

/**
 * Retourne les infos du vendeur connecté.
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

    return NextResponse.json({
      id: currentUser.id,
      name: currentUser.name,
      email: currentUser.email,
      phoneNumber: currentUser.phoneNumber,
    }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error("[vendor/me] error:", err)
    return NextResponse.json(
      { error: "Erreur serveur" },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}