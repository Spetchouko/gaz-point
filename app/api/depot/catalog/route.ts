import { NextRequest, NextResponse } from "next/server"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import {
  createServiceCatalogEntry,
  listServiceCatalog,
} from "@/lib/service-catalog-server"
import type { ServiceCatalogKind } from "@/lib/vendor-service-catalog"

const NO_STORE = { "Cache-Control": "no-store" }

async function requireVendor() {
  const auth = await getProUser()
  if (!auth) {
    return { error: NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 401, headers: NO_STORE }) }
  }
  if (auth.role !== "vendor") {
    return { error: NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403, headers: NO_STORE }) }
  }
  if (!(await hasVendorAccess(auth.user.id))) {
    return {
      error: NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403, headers: NO_STORE },
      ),
    }
  }
  return { auth }
}

/**
 * GET /api/depot/catalog
 * Catalogue durable des marques et grammages pour « Mes services » :
 * valeurs officielles initiales + valeurs ajoutées par les vendeurs.
 */
export async function GET() {
  try {
    const { error } = await requireVendor()
    if (error) return error
    const catalog = await listServiceCatalog()
    return NextResponse.json(catalog, { headers: NO_STORE })
  } catch (err) {
    console.error("[depot/catalog] GET error:", err)
    return NextResponse.json(
      { error: "Impossible de charger le catalogue des marques et grammages" },
      { status: 500, headers: NO_STORE },
    )
  }
}

/**
 * POST /api/depot/catalog { kind: "brand" | "format", value: string }
 * Ajoute durablement une marque ou un grammage manquant. Un doublon
 * (casse/espaces ignorés) renvoie la valeur canonique existante.
 */
export async function POST(req: NextRequest) {
  try {
    const { error } = await requireVendor()
    if (error) return error

    const body = (await req.json().catch(() => null)) as {
      kind?: unknown
      value?: unknown
    } | null
    if (!body || (body.kind !== "brand" && body.kind !== "format")) {
      return NextResponse.json(
        { error: "Le type de valeur (marque ou grammage) est invalide" },
        { status: 400, headers: NO_STORE },
      )
    }

    const kind = body.kind as ServiceCatalogKind
    const result = await createServiceCatalogEntry(kind, body.value)
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400, headers: NO_STORE })
    }

    return NextResponse.json(
      {
        value: result.value,
        created: result.created,
        duplicate: result.duplicate,
        brands: result.catalog.brands,
        formats: result.catalog.formats,
      },
      { headers: NO_STORE },
    )
  } catch (err) {
    console.error("[depot/catalog] POST error:", err)
    return NextResponse.json(
      { error: "Impossible d'enregistrer la valeur dans le catalogue" },
      { status: 500, headers: NO_STORE },
    )
  }
}
