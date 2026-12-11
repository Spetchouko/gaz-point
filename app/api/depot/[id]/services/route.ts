import { NextRequest, NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { db } from "@/db"
import { pointDeVente } from "@/db/schema"
import { invalidateOnPointChange } from "@/lib/server-cache"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import { vendorOwnsDepot } from "@/lib/vendor-depot-access"
import {
  MAX_VENDOR_BRANDS,
  MAX_VENDOR_FORMATS,
  cleanCatalogValues,
} from "@/lib/vendor-catalog"
import {
  filterSupportedDepotFields,
  getDepotRowById,
} from "@/lib/vendor-depot-compat"
import { syncDepotTarifs, validateDepotTarifs } from "@/lib/depot-tarifs"
import {
  MAX_DELIVERY_DESCRIPTION_LENGTH,
  MIN_DELIVERY_FEE_FCFA,
  parseDeliveryFee,
} from "@/lib/vendor-service-catalog"
import { isBuildPhase } from "@/lib/env"

type ServicesPatchBody = {
  deliveryEnabled?: unknown
  exchangeEnabled?: unknown
  gasSaleEnabled?: unknown
  deliveryFee?: unknown
  deliveryDescription?: unknown
  exchangeFee?: unknown
  gasSaleFee?: unknown
  exchangeBrands?: unknown
  exchangeFormats?: unknown
  gasSaleBrands?: unknown
  gasSaleFormats?: unknown
  /** Tarifs d'échange de bouteilles par marque + grammage (nombre libre de propositions). */
  exchangeTarifs?: unknown
  /** Alias « consignation » des tarifs d'échange (même service). */
  consigneTarifs?: unknown
  /** Tarifs de vente de bouteilles complètes par marque + grammage (nombre libre). */
  gasSaleTarifs?: unknown
}

function parseRequiredFee(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 10_000_000) {
    return null
  }
  return numeric
}

function parseOptionalFee(value: unknown, fallback: number | null): number | null | undefined {
  if (value === undefined) return fallback
  if (value === null || value === "") return null
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 10_000_000) {
    return undefined
  }
  return numeric
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params
    const body = (await req.json().catch(() => null)) as ServicesPatchBody | null
    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const point = await getDepotRowById(id)

    if (!vendorOwnsDepot(point, user.id)) {
      return NextResponse.json({ error: "Dépôt introuvable" }, { status: 404 })
    }

    const deliveryEnabled =
      typeof body.deliveryEnabled === "boolean" ? body.deliveryEnabled : point.deliveryEnabled
    const exchangeEnabled =
      typeof body.exchangeEnabled === "boolean" ? body.exchangeEnabled : point.exchangeEnabled
    const gasSaleEnabled =
      typeof body.gasSaleEnabled === "boolean" ? body.gasSaleEnabled : point.gasSaleEnabled

    const deliveryFee = parseRequiredFee(body.deliveryFee, point.deliveryFee)
    if (deliveryFee === null) {
      return NextResponse.json(
        { error: "Les frais de livraison sont invalides" },
        { status: 400 }
      )
    }

    const exchangeFee = parseOptionalFee(body.exchangeFee, point.exchangeFee ?? null)
    if (exchangeFee === undefined) {
      return NextResponse.json(
        { error: "Le prix du service d'échange est invalide" },
        { status: 400 }
      )
    }

    const gasSaleFee = parseOptionalFee(body.gasSaleFee, point.gasSaleFee ?? null)
    if (gasSaleFee === undefined) {
      return NextResponse.json(
        { error: "Le prix du service de vente de gaz est invalide" },
        { status: 400 }
      )
    }

    const exchangeBrands = body.exchangeBrands !== undefined
      ? cleanCatalogValues(body.exchangeBrands, MAX_VENDOR_BRANDS).filter(
          (brand) => brand.length <= 50
        )
      : point.exchangeBrands ?? []

    const exchangeFormats = body.exchangeFormats !== undefined
      ? cleanCatalogValues(body.exchangeFormats, MAX_VENDOR_FORMATS).filter(
          (format) => format.length <= 30
        )
      : point.exchangeFormats ?? []

    const gasSaleBrands = body.gasSaleBrands !== undefined
      ? cleanCatalogValues(body.gasSaleBrands, MAX_VENDOR_BRANDS).filter(
          (brand) => brand.length <= 50
        )
      : point.gasSaleBrands ?? []

    const gasSaleFormats = body.gasSaleFormats !== undefined
      ? cleanCatalogValues(body.gasSaleFormats, MAX_VENDOR_FORMATS).filter(
          (format) => format.length <= 30
        )
      : point.gasSaleFormats ?? []

    // Livraison activée : tarif minimum de 500 FCFA (contrôle serveur).
    if (deliveryEnabled && parseDeliveryFee(deliveryFee) === null) {
      return NextResponse.json(
        { error: `Les frais de livraison doivent être d'au moins ${MIN_DELIVERY_FEE_FCFA} FCFA` },
        { status: 400 },
      )
    }

    const deliveryDescription =
      body.deliveryDescription === undefined
        ? (point.deliveryDescription ?? null)
        : body.deliveryDescription === null || body.deliveryDescription === ""
          ? null
          : typeof body.deliveryDescription === "string"
            ? body.deliveryDescription.trim().slice(0, MAX_DELIVERY_DESCRIPTION_LENGTH) || null
            : undefined
    if (deliveryDescription === undefined) {
      return NextResponse.json(
        { error: "La description de livraison est invalide" },
        { status: 400 },
      )
    }

    // Validation stricte des tarifs AVANT toute écriture du point : un
    // payload invalide ne doit laisser ni interrupteur ni frais à jour.
    const now = new Date()
    // Les tarifs d'échange sont stockés sous le type DB "consigne"
    // (serviceType historique lu par getDepotRowById → consigneTarifs).
    const exchangeTarifsInput = body.exchangeTarifs ?? body.consigneTarifs
    const exchangeValidation = validateDepotTarifs(exchangeTarifsInput, "d'échange")
    if (!exchangeValidation.ok) {
      return NextResponse.json({ error: exchangeValidation.error }, { status: 400 })
    }
    const gasSaleValidation = validateDepotTarifs(body.gasSaleTarifs, "de vente complète")
    if (!gasSaleValidation.ok) {
      return NextResponse.json({ error: gasSaleValidation.error }, { status: 400 })
    }

    // Service désactivé : configuration conservée en base (frais, description,
    // listes héritées inchangés), uniquement non présentée aux clients.
    // Échange et consignation partagent le même interrupteur métier.
    const safeUpdates = await filterSupportedDepotFields({
      deliveryEnabled,
      exchangeEnabled,
      consigneEnabled: exchangeEnabled,
      gasSaleEnabled,
      deliveryFee,
      deliveryDescription,
      exchangeFee,
      gasSaleFee,
      exchangeBrands,
      exchangeFormats,
      gasSaleBrands,
      gasSaleFormats,
      updatedAt: now,
    })
    await db
      .update(pointDeVente)
      .set(safeUpdates)
      .where(and(eq(pointDeVente.id, id), eq(pointDeVente.vendorId, user.id)))

    // Mettre à jour les tarifs par marque + grammage (mise à jour ciblée,
    // transaction atomique côté lib/depot-tarifs). Une liste absente du corps
    // ne touche jamais aux tarifs déjà enregistrés.
    if (exchangeTarifsInput !== undefined) {
      await syncDepotTarifs(id, exchangeValidation.tarifs, "consigne", now)
    }
    if (body.gasSaleTarifs !== undefined) {
      await syncDepotTarifs(id, gasSaleValidation.tarifs, "gas_sale", now)
    }

    const updated = await getDepotRowById(id)
    await invalidateOnPointChange(user.id)
    return NextResponse.json({ point: updated })
  } catch (err) {
    console.error("[depot/services] error:", err)

    const isDev = !isBuildPhase && process.env.NODE_ENV !== "production"
    
    let errorMessage = "Erreur lors de la mise à jour des services"
    let errorDetails: Record<string, unknown> | undefined

    if (isDev && err instanceof Error) {
      errorMessage = err.message
      errorDetails = {
        name: err.name,
        stack: err.stack,
        cause: err.cause,
      }

      const pgError = err as unknown as { code?: string; constraint?: string; detail?: string; table?: string; column?: string }
      if (pgError.code) {
        errorDetails.pgCode = pgError.code
        errorDetails.pgConstraint = pgError.constraint
        errorDetails.pgDetail = pgError.detail
        errorDetails.pgTable = pgError.table
        errorDetails.pgColumn = pgError.column

        switch (pgError.code) {
          case "23505":
            errorMessage = "Conflit lors de la mise à jour des services"
            break
          case "23503":
            errorMessage = "Référence invalide (point introuvable)"
            break
          case "23502":
            errorMessage = `Champ obligatoire manquant: ${pgError.column ?? "inconnu"}`
            break
          case "22P02":
            errorMessage = "Format de données invalide pour l'un des champs"
            break
          case "42703":
            errorMessage = `Colonne manquante en base: ${pgError.column ?? "inconnue"}. Migration requise.`
            break
          case "42P01":
            errorMessage = `Table "${pgError.table ?? "point_de_vente"}" introuvable. Migration requise.`
            break
          case "08006":
          case "08001":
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
