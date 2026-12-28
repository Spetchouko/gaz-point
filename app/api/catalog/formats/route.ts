import { NextRequest, NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { gasFormat } from "@/db/schema"
import { normalizeCatalogValue } from "@/lib/vendor-catalog"

/** Valide et normalise une valeur de grammage (ex: "12,5 kg" ou "12.5"). */
function parseFormatValue(value: string): { name: string; nameKey: string; error?: string } | null {
  const trimmed = value.trim()
  if (!trimmed) return null

  // Accepte nombre positif, entier ou décimal (virgule ou point)
  const normalized = trimmed.replace(/,/g, ".")
  const numeric = Number.parseFloat(normalized)
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return { name: trimmed, nameKey: normalizeCatalogValue(trimmed), error: "Valeur numérique strictement positive requise" }
  }

  // Construire le nom canonique : "X kg" avec le nombre tel que saisi (virgule préservée)
  const name = `${trimmed} kg`
  const nameKey = normalizeCatalogValue(name)

  return { name, nameKey }
}

/** GET /api/catalog/formats — Liste tous les formats en base. */
export async function GET() {
  try {
    const rows = await db
      .select({ id: gasFormat.id, name: gasFormat.name, nameKey: gasFormat.nameKey })
      .from(gasFormat)
      .orderBy(gasFormat.name)

    return NextResponse.json({ formats: rows })
  } catch (err) {
    console.error("[GET /api/catalog/formats] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des formats" },
      { status: 500 }
    )
  }
}

/** POST /api/catalog/formats — Crée un format si celui-ci n'existe pas déjà. */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as { name?: string } | null
    const rawName = body?.name?.trim()
    if (!rawName) {
      return NextResponse.json({ error: "Le grammage est requis" }, { status: 400 })
    }

    const parsed = parseFormatValue(rawName)
    if (!parsed || parsed.error) {
      return NextResponse.json(
        { error: parsed?.error ?? "Grammage invalide" },
        { status: 400 }
      )
    }

    // Vérifier qu'il n'existe pas déjà (casse/espaces ignorés)
    const [existing] = await db
      .select({ id: gasFormat.id, name: gasFormat.name })
      .from(gasFormat)
      .where(eq(gasFormat.nameKey, parsed.nameKey))
      .limit(1)

    if (existing) {
      return NextResponse.json(
        { format: existing, created: false },
        { status: 200 }
      )
    }

    const [created] = await db
      .insert(gasFormat)
      .values({ id: randomUUID(), name: parsed.name, nameKey: parsed.nameKey })
      .returning()

    return NextResponse.json({ format: created, created: true }, { status: 201 })
  } catch (err) {
    console.error("[POST /api/catalog/formats] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la création du format" },
      { status: 500 }
    )
  }
}
