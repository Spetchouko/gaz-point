import { NextResponse } from "next/server"
import { db } from "@/db"
import { user } from "@/db/schema"
import { and, asc, eq, ilike, or } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"

/**
 * Liste légère des vendeurs pour les sélecteurs d'administration.
 * Uniquement trois colonnes, avec recherche et limite : évite de transporter
 * les profils complets (et leurs données personnelles) dans le navigateur.
 */
export async function GET(req: Request) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Accès réservé à l'administration" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const search = (searchParams.get("search") ?? "").trim().slice(0, 100)
    const requestedLimit = Number.parseInt(searchParams.get("limit") ?? "100", 10)
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 200)
      : 100

    const conditions = [eq(user.role, "vendor")]
    if (search) {
      conditions.push(
        or(ilike(user.name, `%${search}%`), ilike(user.email, `%${search}%`))!
      )
    }

    const vendors = await db
      .select({ id: user.id, name: user.name, email: user.email })
      .from(user)
      .where(and(...conditions))
      .orderBy(asc(user.name))
      .limit(limit)

    return NextResponse.json({ vendors })
  } catch (err) {
    console.error("[admin/vendors/list] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des vendeurs" },
      { status: 500 }
    )
  }
}
