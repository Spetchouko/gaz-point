import { NextRequest, NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { db } from "@/db"
import { brand } from "@/db/schema"
import { eq, asc, ilike, sql } from "drizzle-orm"
import { randomUUID } from "node:crypto"

const NO_STORE = { "Cache-Control": "no-store" }

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const rows = await db
      .select({
        id: brand.id,
        name: brand.name,
        status: brand.status,
      })
      .from(brand)
      .where(eq(brand.status, "active"))
      .orderBy(asc(brand.name))

    return NextResponse.json(
      { brands: rows },
      { headers: NO_STORE }
    )
  } catch (err) {
    console.error("[api/brands] GET error:", err)
    return NextResponse.json(
      { error: "Impossible de charger les marques" },
      { status: 500, headers: NO_STORE }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json(
        { error: "Non authentifié" },
        { status: 401, headers: NO_STORE }
      )
    }
    const { user: currentUser, role } = auth
    if (role !== "vendor" && role !== "admin" && role !== "collaborateur") {
      return NextResponse.json(
        { error: "Accès réservé" },
        { status: 403, headers: NO_STORE }
      )
    }

    const body = (await req.json().catch(() => null)) as {
      name?: unknown
    } | null
    if (!body || typeof body.name !== "string") {
      return NextResponse.json(
        { error: "Le nom de la marque est requis" },
        { status: 400, headers: NO_STORE }
      )
    }

    const rawName = body.name.trim()
    if (!rawName) {
      return NextResponse.json(
        { error: "Le nom de la marque est requis" },
        { status: 400, headers: NO_STORE }
      )
    }
    if (rawName.length > 50) {
      return NextResponse.json(
        { error: "La marque doit faire maximum 50 caractères" },
        { status: 400, headers: NO_STORE }
      )
    }

    // Normalisation pour détection de doublon (casse + espaces ignorés)
    const normalized = rawName.replace(/\s+/g, " ").toLowerCase()

    // Vérifier si une marque avec ce nom normalisé existe déjà
    const [duplicate] = await db
      .select({
        id: brand.id,
        name: brand.name,
        status: brand.status,
      })
      .from(brand)
      .where(
        sql`lower(regexp_replace(${brand.name}, '\s+', ' ', 'g')) = ${normalized}`
      )
      .limit(1)

    if (duplicate) {
      return NextResponse.json(
        {
          id: duplicate.id,
          name: duplicate.name,
          status: duplicate.status,
          duplicate: true,
        },
        { status: 200, headers: NO_STORE }
      )
    }

    // Insérer la nouvelle marque avec statut 'pending'
    const id = randomUUID()
    const nameKey = rawName.replace(/\s+/g, " ").toLowerCase()
    await db.insert(brand).values({
      id,
      name: rawName,
      nameKey,
      status: "pending",
    })

    return NextResponse.json(
      {
        id,
        name: rawName,
        status: "pending",
        duplicate: false,
      },
      { status: 201, headers: NO_STORE }
    )
  } catch (err) {
    console.error("[api/brands] POST error:", err)
    return NextResponse.json(
      { error: "Impossible d'enregistrer la marque" },
      { status: 500, headers: NO_STORE }
    )
  }
}
