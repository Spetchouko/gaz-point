import { NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { approveBrand } from "@/lib/brand-service"

const NO_STORE = { "Cache-Control": "no-store" }

export const dynamic = "force-dynamic"

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json(
        { error: "Non authentifié" },
        { status: 401, headers: NO_STORE }
      )
    }
    const { role } = auth
    if (role !== "admin" && role !== "collaborateur") {
      return NextResponse.json(
        { error: "Accès réservé aux administrateurs" },
        { status: 403, headers: NO_STORE }
      )
    }

    const { id } = await params
    const ok = await approveBrand(id)

    if (!ok) {
      return NextResponse.json(
        { error: "Marque introuvable" },
        { status: 404, headers: NO_STORE }
      )
    }

    return NextResponse.json(
      { ok: true, message: "Marque activée" },
      { headers: NO_STORE }
    )
  } catch (err) {
    console.error("[api/brands/[id]/approve] error:", err)
    return NextResponse.json(
      { error: "Impossible d'approuver la marque" },
      { status: 500, headers: NO_STORE }
    )
  }
}
