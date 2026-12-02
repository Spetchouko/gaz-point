import { NextResponse } from "next/server"
import { db } from "@/db"
import { vendorPromoAccess } from "@/db/schema"
import { eq } from "drizzle-orm"
import { getProUser } from "@/lib/session"

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Accès réservé aux administrateurs" }, { status: 403 })
    }

    const { id } = await params
    const body = await req.json()
    const { action } = body // "revoke"

    if (action !== "revoke") {
      return NextResponse.json({ error: "Action non supportée" }, { status: 400 })
    }

    const [promo] = await db
      .select()
      .from(vendorPromoAccess)
      .where(eq(vendorPromoAccess.id, id))
      .limit(1)

    if (!promo) {
      return NextResponse.json({ error: "Accès promotionnel introuvable" }, { status: 404 })
    }

    if (promo.status !== "active") {
      return NextResponse.json({ error: "Cet accès n'est pas actif" }, { status: 400 })
    }

    const now = new Date()
    const [updated] = await db
      .update(vendorPromoAccess)
      .set({
        status: "revoked",
        revokedBy: currentUser.id,
        revokedAt: now,
        updatedAt: now,
      })
      .where(eq(vendorPromoAccess.id, id))
      .returning()

    return NextResponse.json({ promoAccess: updated })
  } catch (err) {
    console.error("[admin/vendors/promo-access PATCH] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}