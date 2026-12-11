import { randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { eq, sql, type SQLChunk } from "drizzle-orm"
import { db } from "@/db"
import { pointDeVente, vendorOnboarding } from "@/db/schema"
import { invalidateOnPointChange } from "@/lib/server-cache"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import {
  MAX_VENDOR_BRANDS,
  MAX_VENDOR_FORMATS,
  cleanCatalogValues,
} from "@/lib/vendor-catalog"
import { syncDepotTarifs, validateDepotTarifs } from "@/lib/depot-tarifs"
import {
  MAX_DELIVERY_DESCRIPTION_LENGTH,
  MIN_DELIVERY_FEE_FCFA,
  parseDeliveryFee,
} from "@/lib/vendor-service-catalog"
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

    if (!(await hasVendorAccess(user.id))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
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
      deliveryDescription?: unknown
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
      isActive?: unknown
      /** Tarifs de consignation par marque + grammage. */
      consigneTarifs?: unknown
      /** Alias « échange » des tarifs de consignation (même service). */
      exchangeTarifs?: unknown
      /** Tarifs de vente de bouteilles complètes par marque + grammage. */
      gasSaleTarifs?: unknown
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
    // L'échange et la consignation sont le même service côté tarifs : quand
    // un seul des deux interrupteurs est fourni, il pilote les deux colonnes.
    const consigneEnabled =
      typeof body.consigneEnabled === "boolean"
        ? body.consigneEnabled
        : exchangeEnabled
    const isActive = typeof body.isActive === "boolean" ? body.isActive : true

    const deliveryDescription =
      typeof body.deliveryDescription === "string"
        ? body.deliveryDescription.trim().slice(0, MAX_DELIVERY_DESCRIPTION_LENGTH) || null
        : null

    const deliveryFee = parseRequiredFee(body.deliveryFee, 0)
    if (deliveryFee === null) {
      return NextResponse.json({ error: "Les frais de livraison sont invalides" }, { status: 400 })
    }
    // Livraison activée : tarif minimum de 500 FCFA, contrôlé côté serveur.
    // Désactivée : le tarif saisi est conservé tel quel (configuration non
    // effacée), simplement non présenté aux clients.
    if (deliveryEnabled && parseDeliveryFee(deliveryFee) === null) {
      return NextResponse.json(
        { error: `Les frais de livraison doivent être d'au moins ${MIN_DELIVERY_FEE_FCFA} FCFA` },
        { status: 400 },
      )
    }
    const finalDeliveryFee = deliveryFee ?? 0

    const exchangeFee = parseOptionalFee(body.exchangeFee)
    if (exchangeFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service d'échange est invalide" }, { status: 400 })
    }
    const gasSaleFee = parseOptionalFee(body.gasSaleFee)
    if (gasSaleFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service de vente de gaz est invalide" }, { status: 400 })
    }

    const consigneFee = parseOptionalFee(body.consigneFee)
    if (consigneFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service de consigne est invalide" }, { status: 400 })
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
    const consigneBrands = cleanCatalogValues(body.consigneBrands, MAX_VENDOR_BRANDS).filter(
      (brand) => brand.length <= 50
    )
    const consigneFormats = cleanCatalogValues(body.consigneFormats, MAX_VENDOR_FORMATS).filter(
      (format) => format.length <= 30
    )

    // Validation stricte des tarifs avant toute écriture (400 si invalide).
    const consigneTarifsInput = body.consigneTarifs ?? body.exchangeTarifs
    const consigneValidation = validateDepotTarifs(consigneTarifsInput, "d'échange")
    if (!consigneValidation.ok) {
      return NextResponse.json({ error: consigneValidation.error }, { status: 400 })
    }
    const gasSaleValidation = validateDepotTarifs(body.gasSaleTarifs, "de vente complète")
    if (!gasSaleValidation.ok) {
      return NextResponse.json({ error: gasSaleValidation.error }, { status: 400 })
    }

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
      deliveryFee: finalDeliveryFee,
      deliveryDescription,
      exchangeEnabled,
      // Configuration conservée même service désactivé (non présentée aux
      // clients tant que l'interrupteur est éteint).
      exchangeFee,
      exchangeBrands,
      exchangeFormats,
      gasSaleEnabled,
      gasSaleFee,
      gasSaleBrands,
      gasSaleFormats,
      consigneEnabled,
      consigneFee,
      consigneBrands,
      consigneFormats,
      vendorId: user.id,
      isActive,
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
    // Construit l'INSERT dynamiquement selon les colonnes réellement présentes
    // dans Neon (via filterSupportedDepotFields + introspection). Cela évite
    // d'écrire dans des colonnes absentes (exchange_fee, gas_sale_fee,
    // gas_sale_brands, gas_sale_formats, latitude, longitude) qui provoqueraient
    // une erreur "column does not exist". Même approche que la route PATCH.
    //
    // Le driver Neon HTTP (drizzle-orm/neon-http) ne supporte pas db.transaction().
    // On utilise db.execute avec sql template pour garantir une sérialisation
    // correcte des colonnes text[] (brands, formats, etc.) en tant que littéraux
    // de tableau PostgreSQL.
    const DEPOT_COLUMN_MAP: Record<string, string> = {
      id: "id",
      name: "name",
      district: "district",
      address: "address",
      phone: "phone",
      latitude: "latitude",
      longitude: "longitude",
      brands: "brands",
      formats: "formats",
      deliveryEnabled: "delivery_enabled",
      deliveryFee: "delivery_fee",
      deliveryDescription: "delivery_description",
      exchangeEnabled: "exchange_enabled",
      exchangeFee: "exchange_fee",
      exchangeBrands: "exchange_brands",
      exchangeFormats: "exchange_formats",
      gasSaleEnabled: "gas_sale_enabled",
      gasSaleFee: "gas_sale_fee",
      gasSaleBrands: "gas_sale_brands",
      gasSaleFormats: "gas_sale_formats",
      consigneEnabled: "consigne_enabled",
      consigneFee: "consigne_fee",
      consigneBrands: "consigne_brands",
      consigneFormats: "consigne_formats",
      vendorId: "vendor_id",
      isActive: "is_active",
      createdAt: "created_at",
      updatedAt: "updated_at",
    }

    const ARRAY_FIELDS = new Set([
      "brands",
      "formats",
      "exchangeBrands",
      "exchangeFormats",
      "gasSaleBrands",
      "gasSaleFormats",
      "consigneBrands",
      "consigneFormats",
    ])

    const insertColumns: string[] = []
    const insertValues: Array<string | number | boolean | unknown> = []

    for (const [key, value] of Object.entries(depotValues)) {
      if (value === undefined || value === null) continue
      const column = DEPOT_COLUMN_MAP[key]
      if (!column) continue

      insertColumns.push(column)
      if (ARRAY_FIELDS.has(key)) {
        insertValues.push(formatTextArray(value as string[]))
      } else {
        insertValues.push(value)
      }
    }

    if (insertColumns.length === 0) {
      return NextResponse.json(
        { error: "Aucune colonne supportée pour l'insertion" },
        { status: 500 }
      )
    }

    const columnFragments = insertColumns.map((c) => sql.raw(`"${c}"`))
    await db.execute(sql`
      INSERT INTO "point_de_vente" (${sql.join(
        columnFragments,
        sql.raw(", ")
      )}) VALUES (${sql.join(insertValues as SQLChunk[], sql.raw(", "))})
    `)

    // 2bis. Insérer les tarifs de services (consignation et vente complète)
    if (consigneTarifsInput !== undefined) {
      await syncDepotTarifs(pointId, consigneValidation.tarifs, "consigne", now)
    }
    if (body.gasSaleTarifs !== undefined) {
      await syncDepotTarifs(pointId, gasSaleValidation.tarifs, "gas_sale", now)
    }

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
