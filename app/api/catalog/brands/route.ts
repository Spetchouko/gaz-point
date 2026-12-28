import { NextRequest, NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { brand } from "@/db/schema"
import { normalizeCatalogValue } from "@/lib/vendor-catalog"

export const dynamic = "force-dynamic"

/** GET /api/catalog/brands — Liste toutes les marques actives en base. */
export async function GET() {
  try {
    const rows = await db
      .select({ id: brand.id, name: brand.name, nameKey: brand.nameKey })
      .from(brand)
      .where(eq(brand.status, "active"))
      .orderBy(brand.name)

    return NextResponse.json({ brands: rows })
  } catch (err) {
    console.error("[GET /api/catalog/brands] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des marques" },
      { status: 500 }
    )
  }
}

/** POST /api/catalog/brands — Crée une marque si elle n'existe pas déjà. */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as { name?: string } | null
    const name = body?.name?.trim()
    if (!name) {
      return NextResponse.json({ error: "Le nom de la marque est requis" }, { status: 400 })
    }
    if (name.length > 50) {
      return NextResponse.json({ error: "Le nom de la marque est trop long" }, { status: 400 })
    }

    const nameKey = normalizeCatalogValue(name)

    // Vérifier qu'elle n'existe pas déjà (casse/espaces ignorés)
    const [existing] = await db
      .select({ id: brand.id, name: brand.name })
      .from(brand)
      .where(eq(brand.nameKey, nameKey))
      .limit(1)

    if (existing) {
      return NextResponse.json(
        { brand: existing, created: false },
        { status: 200 }
      )
    }

    const [created] = await db
      .insert(brand)
      .values({ id: randomUUID(), name, nameKey, status: "active" })
      .returning()

    return NextResponse.json({ brand: created, created: true }, { status: 201 })
  } catch (err) {
    console.error("[POST /api/catalog/brands] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la création de la marque" },
      { status: 500 }
    )
  }
}
