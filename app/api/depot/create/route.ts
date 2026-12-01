import { randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { eq, sql } from "drizzle-orm"
import { db } from "@/db"
import { pointDeVente, vendorOnboarding } from "@/db/schema"
import { invalidateOnPointChange } from "@/lib/server-cache"
import { getProUser } from "@/lib/session"
import {
  MAX_VENDOR_BRANDS,
  MAX_VENDOR_FORMATS,
  cleanCatalogValues,
} from "@/lib/vendor-catalog"
import {
  filterSupportedDepotFields,
  getDepotRowById,
} from "@/lib/vendor-depot-compat"
import { isBuildPhase } from "@/lib/env"

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim().slice(0, max)
  return trimmed.length > 0 ? trimmed : null
}

function cleanCoordinate(value: unknown): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === "") return null
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(numeric) || numeric < -180 || numeric > 180) {
    return undefined
  }
  return String(numeric)
}

function parseRequiredFee(value: unknown, fallback = 0): number | null {
  if (value === undefined || value === null || value === "") return fallback
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 10_000_000) {
    return null
  }
  return numeric
}

function parseOptionalFee(value: unknown): number | null | "invalid" {
  if (value === undefined || value === null || value === "") return null
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 10_000_000) {
    return "invalid"
  }
  return numeric
}

/**
 * Formate un tableau de chaînes en littéral de tableau PostgreSQL text[].
 *
 * Le driver Neon HTTP (drizzle-orm/neon-http) étend parfois chaque élément
 * d'un tableau JavaScript comme un paramètre séparé, alors que le template
 * SQL n'a qu'un seul placeholder par colonne. Cela décale toute la
 * numérotation des paramètres et provoque une erreur de type ou de nombre
 * de paramètres. En utilisant ARRAY[...]::text[] avec des paramètres
 * nommés individuellement, chaque élément est correctement lié.
 */
function formatTextArray(values: string[] | null | undefined): unknown {
  if (!values || values.length === 0) {
    return sql`ARRAY[]::text[]`
  }
  // sql.join avec un séparateur de chaîne peut perdre les virgules lorsqu'il
  // est imbriqué dans un autre template sql avec le driver Neon HTTP.
  // On utilise sql.raw avec des littéraux échappés pour garantir la séparation
  // par virgule entre chaque élément du tableau.
  const escaped = values.map((v) => `'${String(v).replace(/'/g, "''")}'`)
  return sql.raw(`ARRAY[${escaped.join(", ")}]::text[]`)
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 401 })
    }
    const { user, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    const body = (await req.json().catch(() => null)) as {
      name?: string
      district?: string
      address?: string
      phone?: string
      latitude?: unknown
      longitude?: unknown
      brands?: string[]
      formats?: string[]
      deliveryEnabled?: unknown
      deliveryFee?: unknown
      exchangeEnabled?: unknown
      exchangeFee?: unknown
      exchangeBrands?: unknown
      exchangeFormats?: unknown
      gasSaleEnabled?: unknown
      gasSaleFee?: unknown
      gasSaleBrands?: unknown
      gasSaleFormats?: unknown
      consigneEnabled?: unknown
      consigneFee?: unknown
      consigneBrands?: unknown
      consigneFormats?: unknown
    } | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const name = cleanText(body.name, 100)
    const district = cleanText(body.district, 100)
    const address = cleanText(body.address, 200)
    const phone = cleanText(body.phone, 30)
    const latitude = cleanCoordinate(body.latitude)
    const longitude = cleanCoordinate(body.longitude)

    if (
      (body.latitude !== undefined && latitude === undefined) ||
      (body.longitude !== undefined && longitude === undefined)
    ) {
      return NextResponse.json(
        { error: "Les coordonnées GPS sont invalides" },
        { status: 400 }
      )
    }

    if (!name || !district || !address) {
      return NextResponse.json(
        { error: "Le nom, le quartier et l'adresse sont obligatoires" },
        { status: 400 }
      )
    }

    const brands = cleanCatalogValues(body.brands, MAX_VENDOR_BRANDS).filter(
      (brand) => brand.length <= 50
    )
    const formats = cleanCatalogValues(body.formats, MAX_VENDOR_FORMATS).filter(
      (format) => format.length <= 30
    )

    if (brands.length === 0) {
      return NextResponse.json(
        { error: "Sélectionnez au moins une marque" },
        { status: 400 }
      )
    }
    if (formats.length === 0) {
      return NextResponse.json(
        { error: "Sélectionnez au moins un grammage" },
        { status: 400 }
      )
    }

    const deliveryEnabled = typeof body.deliveryEnabled === "boolean" ? body.deliveryEnabled : false
    const exchangeEnabled = typeof body.exchangeEnabled === "boolean" ? body.exchangeEnabled : false
    const gasSaleEnabled = typeof body.gasSaleEnabled === "boolean" ? body.gasSaleEnabled : false

    const deliveryFee = parseRequiredFee(body.deliveryFee, 0)
    if (deliveryFee === null) {
      return NextResponse.json({ error: "Les frais de livraison sont invalides" }, { status: 400 })
    }
    const exchangeFee = parseOptionalFee(body.exchangeFee)
    if (exchangeFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service d'échange est invalide" }, { status: 400 })
    }
    const gasSaleFee = parseOptionalFee(body.gasSaleFee)
    if (gasSaleFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service de vente de gaz est invalide" }, { status: 400 })
    }

    const exchangeBrands = cleanCatalogValues(body.exchangeBrands, MAX_VENDOR_BRANDS).filter(
      (brand) => brand.length <= 50
    )
    const exchangeFormats = cleanCatalogValues(body.exchangeFormats, MAX_VENDOR_FORMATS).filter(
      (format) => format.length <= 30
    )
    const gasSaleBrands = cleanCatalogValues(body.gasSaleBrands, MAX_VENDOR_BRANDS).filter(
      (brand) => brand.length <= 50
    )
    const gasSaleFormats = cleanCatalogValues(body.gasSaleFormats, MAX_VENDOR_FORMATS).filter(
      (format) => format.length <= 30
    )

    const consigneEnabled = typeof body.consigneEnabled === "boolean" ? body.consigneEnabled : false
    const consigneFee = parseOptionalFee(body.consigneFee)
    if (consigneFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service de consigne est invalide" }, { status: 400 })
    }
    const consigneBrands = cleanCatalogValues(body.consigneBrands, MAX_VENDOR_BRANDS).filter(
      (brand) => brand.length <= 50
    )
    const consigneFormats = cleanCatalogValues(body.consigneFormats, MAX_VENDOR_FORMATS).filter(
      (format) => format.length <= 30
    )

    // Allow multiple depots per vendor - no limit check

    const pointId = randomUUID()
    const now = new Date()

    const depotValues = await filterSupportedDepotFields({
      id: pointId,
      name,
      district,
      address,
      phone,
      latitude,
      longitude,
      brands,
      formats,
      deliveryEnabled,
      deliveryFee: deliveryEnabled ? deliveryFee : 0,
      exchangeEnabled,
      exchangeFee: exchangeEnabled ? exchangeFee : null,
      exchangeBrands: exchangeEnabled ? exchangeBrands : [],
      exchangeFormats: exchangeEnabled ? exchangeFormats : [],
      gasSaleEnabled,
      gasSaleFee: gasSaleEnabled ? gasSaleFee : null,
      gasSaleBrands: gasSaleEnabled ? gasSaleBrands : [],
      gasSaleFormats: gasSaleEnabled ? gasSaleFormats : [],
      consigneEnabled,
      consigneFee: consigneEnabled ? consigneFee : null,
      consigneBrands: consigneEnabled ? consigneBrands : [],
      consigneFormats: consigneEnabled ? consigneFormats : [],
      vendorId: user.id,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })

    // Le driver Neon HTTP (drizzle-orm/neon-http) ne supporte pas db.transaction().
    // On exécute séquentiellement : l'atomicité est gérée côté application.
    // 1. Vérifier s'il existe déjà un dépôt pour ce vendeur
    const [existingDepot] = await db
      .select({ id: pointDeVente.id })
      .from(pointDeVente)
      .where(eq(pointDeVente.vendorId, user.id))
      .limit(1)

    // 2. Insérer le nouveau point de vente
    // Utilise db.execute avec sql template plutôt que db.insert().values()
    // pour garantir une sérialisation correcte des colonnes text[]
    // (brands, formats, exchange_brands, etc.) en tant que littéraux de
    // tableau PostgreSQL. Le driver Neon HTTP étend sinon chaque élément de
    // tableau comme un paramètre séparé, décalant tous les paramètres
    // suivants et provoquant une erreur de liaison.
    await db.execute(sql`
      insert into "point_de_vente" (
        id, name, district, address, phone,
        brands, formats,
        delivery_enabled, delivery_fee,
        exchange_enabled, exchange_fee,
        exchange_brands, exchange_formats,
        gas_sale_enabled, gas_sale_fee,
        gas_sale_brands, gas_sale_formats,
        vendor_id, is_active,
        created_at, updated_at
      ) values (
        ${depotValues.id}, ${depotValues.name}, ${depotValues.district},
        ${depotValues.address}, ${depotValues.phone},
        ${formatTextArray(depotValues.brands as string[])},
        ${formatTextArray(depotValues.formats as string[])},
        ${depotValues.deliveryEnabled}, ${depotValues.deliveryFee},
        ${depotValues.exchangeEnabled}, ${depotValues.exchangeFee},
        ${formatTextArray(depotValues.exchangeBrands as string[])},
        ${formatTextArray(depotValues.exchangeFormats as string[])},
        ${depotValues.gasSaleEnabled}, ${depotValues.gasSaleFee},
        ${formatTextArray(depotValues.gasSaleBrands as string[])},
        ${formatTextArray(depotValues.gasSaleFormats as string[])},
        ${depotValues.consigneEnabled}, ${depotValues.consigneFee},
        ${formatTextArray(depotValues.consigneBrands as string[])},
        ${formatTextArray(depotValues.consigneFormats as string[])},
        ${depotValues.vendorId}, ${depotValues.isActive},
        ${depotValues.createdAt}, ${depotValues.updatedAt}
      )
    `)

    // 3. Mettre à jour le brouillon d'onboarding si c'est le premier dépôt
    // Le brouillon d'onboarding décrit le premier établissement uniquement :
    // les suivants restent des points indépendants et ne l'écrasent pas.
    if (!existingDepot) {
      await db
        .update(vendorOnboarding)
        .set({
          status: "completed",
          pointDeVenteId: pointId,
          pointName: name,
          district,
          address,
          phone,
          brands,
          updatedAt: now,
        })
        .where(eq(vendorOnboarding.userId, user.id))
    }

    const point = await getDepotRowById(pointId)
    await invalidateOnPointChange(user.id)

    return NextResponse.json({ point }, { status: 201 })
  } catch (err) {
    console.error("[depot/create] error:", err)

    // En développement, retourner les détails techniques pour diagnostic
    // En production, message générique sans exposition de détails internes
    const isDev = !isBuildPhase && process.env.NODE_ENV !== "production"
    
    let errorMessage = "Erreur lors de la création du dépôt"
    let errorDetails: Record<string, unknown> | undefined

    if (isDev && err instanceof Error) {
      errorMessage = err.message
      errorDetails = {
        name: err.name,
        stack: err.stack,
        cause: err.cause,
      }

      // Erreurs PostgreSQL spécifiques (via node-postgres / Neon driver)
      const pgError = err as unknown as { code?: string; constraint?: string; detail?: string; table?: string; column?: string }
      if (pgError.code) {
        errorDetails.pgCode = pgError.code
        errorDetails.pgConstraint = pgError.constraint
        errorDetails.pgDetail = pgError.detail
        errorDetails.pgTable = pgError.table
        errorDetails.pgColumn = pgError.column

        // Messages plus explicites selon le code d'erreur
        switch (pgError.code) {
          case "23505": // unique_violation
            errorMessage = "Un point de vente avec ces caractéristiques existe déjà"
            break
          case "23503": // foreign_key_violation
            errorMessage = "Référence invalide (vendeur introuvable)"
            break
          case "23502": // not_null_violation
            errorMessage = `Champ obligatoire manquant: ${pgError.column ?? "inconnu"}`
            break
          case "22P02": // invalid_text_representation
            errorMessage = "Format de données invalide pour l'un des champs"
            break
          case "42703": // undefined_column
            errorMessage = `Colonne manquante en base: ${pgError.column ?? "inconnue"}. Migration requise.`
            break
          case "42P01": // undefined_table
            errorMessage = "Table point_de_vente introuvable. Migration requise."
            break
          case "08006": // connection_failure
          case "08001": // sqlclient_unable_to_establish_sqlconnection
            errorMessage = "Perte de connexion à la base de données. Réessayez."
            break
        }
      }
    }

    return NextResponse.json(
      { error: errorMessage, details: errorDetails },
      { status: 500 }
    )
  }
}
