import { NextRequest, NextResponse } from "next/server"
import { and, count, eq, inArray } from "drizzle-orm"
import { db } from "@/db"
import { disponibilite, pointDeVente, reservation, avis, pointDeVenteRating, pointDeVenteTarif, pointDeVenteBouteille } from "@/db/schema"
import { invalidateOnPointChange } from "@/lib/server-cache"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import { vendorOwnsDepot } from "@/lib/vendor-depot-access"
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

type DepotPatchBody = {
  name?: unknown
  district?: unknown
  address?: unknown
  phone?: unknown
  latitude?: unknown
  longitude?: unknown
  brands?: unknown
  formats?: unknown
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
}

function cleanText(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== "string") return undefined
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

function parseRequiredFee(value: unknown): number | null | undefined {
  if (value === undefined) return undefined
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 10_000_000) {
    return null
  }
  return numeric
}

function parseOptionalFeeStrict(value: unknown): number | null | "invalid" | undefined {
  if (value === undefined) return undefined
  if (value === null || value === "") return null
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 10_000_000) {
    return "invalid"
  }
  return numeric
}

/**
 * GET /api/depot/[id]
 * Retourne un point de vente appartenant au vendeur connecté.
 */
export async function GET(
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
    const point = await getDepotRowById(id)

    if (!vendorOwnsDepot(point, user.id)) {
      return NextResponse.json({ error: "Dépôt introuvable" }, { status: 404 })
    }

    return NextResponse.json({ point })
  } catch (err) {
    console.error("[depot/get] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération du dépôt" },
      { status: 500 }
    )
  }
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
    const body = (await req.json().catch(() => null)) as DepotPatchBody | null
    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const point = await getDepotRowById(id)

    if (!vendorOwnsDepot(point, user.id)) {
      return NextResponse.json({ error: "Dépôt introuvable" }, { status: 404 })
    }

    const name = cleanText(body.name, 100)
    const district = cleanText(body.district, 100)
    const address = cleanText(body.address, 200)
    const phone = cleanText(body.phone, 30)
    const latitude = cleanCoordinate(body.latitude)
    const longitude = cleanCoordinate(body.longitude)

    // On construit d'abord un jeu de champs élargi : le schéma Drizzle ne
    // contient pas les colonnes GPS, mais l'API les accepte pour rester
    // compatible si elles sont migrées plus tard. filterSupportedDepotFields
    // retire les champs absents de Neon avant l'écriture.
    const updates: Record<string, unknown> = {
      updatedAt: new Date(),
    }

    if (name !== undefined) updates.name = name ?? undefined
    if (district !== undefined) updates.district = district ?? undefined
    if (address !== undefined) updates.address = address ?? undefined
    if (phone !== undefined) updates.phone = phone
    if (latitude !== undefined) updates.latitude = latitude
    if (longitude !== undefined) updates.longitude = longitude

    if (body.brands !== undefined) {
      const brands = cleanCatalogValues(body.brands, MAX_VENDOR_BRANDS).filter(
        (brand) => brand.length <= 50
      )
      if (brands.length === 0) {
        return NextResponse.json(
          { error: "Sélectionnez au moins une marque" },
          { status: 400 }
        )
      }
      updates.brands = brands
    }

    if (body.formats !== undefined) {
      const formats = cleanCatalogValues(body.formats, MAX_VENDOR_FORMATS).filter(
        (format) => format.length <= 30
      )
      if (formats.length === 0) {
        return NextResponse.json(
          { error: "Sélectionnez au moins un grammage" },
          { status: 400 }
        )
      }
      updates.formats = formats
    }

    if ([name, district, address].some((value) => value === null)) {
      return NextResponse.json(
        { error: "Le nom, le quartier et l'adresse sont obligatoires" },
        { status: 400 }
      )
    }
    if (
      (body.latitude !== undefined && latitude === undefined) ||
      (body.longitude !== undefined && longitude === undefined)
    ) {
      return NextResponse.json(
        { error: "Les coordonnées GPS sont invalides" },
        { status: 400 }
      )
    }

    if (typeof body.deliveryEnabled === "boolean") updates.deliveryEnabled = body.deliveryEnabled
    if (typeof body.exchangeEnabled === "boolean") updates.exchangeEnabled = body.exchangeEnabled
    if (typeof body.gasSaleEnabled === "boolean") updates.gasSaleEnabled = body.gasSaleEnabled
    if (typeof body.isActive === "boolean") updates.isActive = body.isActive

    if (body.deliveryDescription !== undefined) {
      if (body.deliveryDescription === null || body.deliveryDescription === "") {
        updates.deliveryDescription = null
      } else if (typeof body.deliveryDescription === "string") {
        updates.deliveryDescription =
          body.deliveryDescription.trim().slice(0, MAX_DELIVERY_DESCRIPTION_LENGTH) || null
      } else {
        return NextResponse.json(
          { error: "La description de livraison est invalide" },
          { status: 400 },
        )
      }
    }

    const deliveryFee = parseRequiredFee(body.deliveryFee)
    if (body.deliveryFee !== undefined && deliveryFee === null) {
      return NextResponse.json({ error: "Les frais de livraison sont invalides" }, { status: 400 })
    }
    if (deliveryFee != null) updates.deliveryFee = deliveryFee

    const exchangeFee = parseOptionalFeeStrict(body.exchangeFee)
    if (exchangeFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service d'échange est invalide" }, { status: 400 })
    }
    if (exchangeFee !== undefined) updates.exchangeFee = exchangeFee

    const gasSaleFee = parseOptionalFeeStrict(body.gasSaleFee)
    if (gasSaleFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service de vente de gaz est invalide" }, { status: 400 })
    }
    if (gasSaleFee !== undefined) updates.gasSaleFee = gasSaleFee

    if (body.exchangeBrands !== undefined) {
      updates.exchangeBrands = cleanCatalogValues(body.exchangeBrands, MAX_VENDOR_BRANDS).filter(
        (brand) => brand.length <= 50
      )
    }
    if (body.exchangeFormats !== undefined) {
      updates.exchangeFormats = cleanCatalogValues(body.exchangeFormats, MAX_VENDOR_FORMATS).filter(
        (format) => format.length <= 30
      )
    }
    if (body.gasSaleBrands !== undefined) {
      updates.gasSaleBrands = cleanCatalogValues(body.gasSaleBrands, MAX_VENDOR_BRANDS).filter(
        (brand) => brand.length <= 50
      )
    }
    if (body.gasSaleFormats !== undefined) {
      updates.gasSaleFormats = cleanCatalogValues(body.gasSaleFormats, MAX_VENDOR_FORMATS).filter(
        (format) => format.length <= 30
      )
    }

    if (typeof body.consigneEnabled === "boolean") updates.consigneEnabled = body.consigneEnabled

    const consigneFee = parseOptionalFeeStrict(body.consigneFee)
    if (consigneFee === "invalid") {
      return NextResponse.json({ error: "Le prix du service de consigne est invalide" }, { status: 400 })
    }
    if (consigneFee !== undefined) updates.consigneFee = consigneFee

    if (body.consigneBrands !== undefined) {
      updates.consigneBrands = cleanCatalogValues(body.consigneBrands, MAX_VENDOR_BRANDS).filter(
        (brand) => brand.length <= 50
      )
    }
    if (body.consigneFormats !== undefined) {
      updates.consigneFormats = cleanCatalogValues(body.consigneFormats, MAX_VENDOR_FORMATS).filter(
        (format) => format.length <= 30
      )
    }

    // Validation stricte des tarifs AVANT toute écriture : un payload invalide
    // est refusé (400) plutôt que d'être interprété comme « masquer tout ».
    const consigneTarifsInput = body.consigneTarifs ?? body.exchangeTarifs
    const consigneValidation = validateDepotTarifs(consigneTarifsInput, "d'échange")
    if (!consigneValidation.ok) {
      return NextResponse.json({ error: consigneValidation.error }, { status: 400 })
    }
    const gasSaleValidation = validateDepotTarifs(body.gasSaleTarifs, "de vente complète")
    if (!gasSaleValidation.ok) {
      return NextResponse.json({ error: gasSaleValidation.error }, { status: 400 })
    }

    const now = new Date()
    // État final après fusion avec la ligne existante : le tarif minimum de
    // livraison (500 FCFA) s'applique dès que le service est activé, que
    // l'activation vienne de ce payload ou d'un enregistrement antérieur.
    const finalDeliveryEnabled =
      typeof updates.deliveryEnabled === "boolean"
        ? updates.deliveryEnabled
        : point.deliveryEnabled
    const finalDeliveryFee =
      typeof updates.deliveryFee === "number" ? updates.deliveryFee : point.deliveryFee
    if (finalDeliveryEnabled && parseDeliveryFee(finalDeliveryFee) === null) {
      return NextResponse.json(
        { error: `Les frais de livraison doivent être d'au moins ${MIN_DELIVERY_FEE_FCFA} FCFA` },
        { status: 400 },
      )
    }
    // Échange et consignation : même service, les deux colonnes restent
    // cohérentes quand un seul interrupteur est fourni.
    if (typeof body.exchangeEnabled === "boolean" && typeof body.consigneEnabled !== "boolean") {
      updates.consigneEnabled = body.exchangeEnabled
    }
    if (typeof body.consigneEnabled === "boolean" && typeof body.exchangeEnabled !== "boolean") {
      updates.exchangeEnabled = body.consigneEnabled
    }
    // Service désactivé : la configuration (tarif de livraison, description,
    // frais et listes héritées) est conservée en base ; seul l'interrupteur
    // et la présentation publique changent.

    // Certaines colonnes du schéma Drizzle ne sont pas migrées dans Neon :
    // on n'écrit que celles qui existent réellement, puis on relit la ligne.
    const safeUpdates = await filterSupportedDepotFields(updates)
    await db
      .update(pointDeVente)
      .set(safeUpdates as Partial<typeof pointDeVente.$inferInsert>)
      .where(and(eq(pointDeVente.id, id), eq(pointDeVente.vendorId, user.id)))

    // Mettre à jour les tarifs de services (mise à jour ciblée, atomique).
    // Une liste absente du corps ne touche pas aux tarifs enregistrés.
    if (consigneTarifsInput !== undefined) {
      await syncDepotTarifs(id, consigneValidation.tarifs, "consigne", now)
    }
    if (body.gasSaleTarifs !== undefined) {
      await syncDepotTarifs(id, gasSaleValidation.tarifs, "gas_sale", now)
    }

    const updated = await getDepotRowById(id)
    await invalidateOnPointChange(user.id)
    return NextResponse.json({ point: updated })
  } catch (err) {
    console.error("[depot/patch] error:", err)

    const isDev = !isBuildPhase && process.env.NODE_ENV !== "production"
    
    let errorMessage = "Erreur lors de la mise à jour du dépôt"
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
            errorMessage = "Conflit: un point de vente avec ces caractéristiques existe déjà"
            break
          case "23503":
            errorMessage = "Référence invalide (vendeur ou point introuvable)"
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
            errorMessage = "Table point_de_vente introuvable. Migration requise."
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

/**
 * DELETE /api/depot/[id]
 * Supprime un point de vente appartenant au vendeur connecté.
 *
 * Règles de sécurité :
 * - Le vendeur doit être authentifié et posséder le point de vente.
 * - Toutes les données associées sont supprimées : disponibilités, tarifs,
 *   bouteilles, ratings, avis et réservations liées à ce point de vente.
 * - Les réservations en cours (confirmed, pending) bloquent la suppression.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 401 }
      )
    }
    const { user, role } = auth
    if (role !== "vendor") {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 403 }
      )
    }

    if (!(await hasVendorAccess(user.id))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
    }

    const { id } = await params

    // Vérifier que le point existe et appartient au vendeur connecté.
    const point = await getDepotRowById(id)
    if (!vendorOwnsDepot(point, user.id)) {
      return NextResponse.json(
        { error: "Dépôt introuvable" },
        { status: 404 }
      )
    }

    // Vérifier s'il existe des réservations en cours qui bloquent la suppression.
    const activeReservations = await db
      .select({ count: count() })
      .from(reservation)
      .where(
        and(
          eq(reservation.pointId, id),
          inArray(reservation.status, ["confirmed", "pending"])
        )
      )

    const activeReservationCount = Number(activeReservations[0]?.count ?? 0)
    if (activeReservationCount > 0) {
      return NextResponse.json(
        {
          error:
            "Impossible de supprimer ce point de vente : il possède des réservations en cours (confirmées ou en attente). Veuillez d'abord les traiter (retirer ou annuler).",
          hasActiveReservations: true,
          activeReservationCount,
        },
        { status: 409 }
      )
    }

    // Compter les dépendances pour le message de retour.
    const [availabilityCountResult, tarifsCountResult, bouteillesCountResult, ratingsCountResult, reservationsTotalResult, avisCountResult] =
      await Promise.all([
        db.select({ count: count() }).from(disponibilite).where(eq(disponibilite.pointId, id)),
        db.select({ count: count() }).from(pointDeVenteTarif).where(eq(pointDeVenteTarif.pointDeVenteId, id)),
        db.select({ count: count() }).from(pointDeVenteBouteille).where(eq(pointDeVenteBouteille.pointDeVenteId, id)),
        db.select({ count: count() }).from(pointDeVenteRating).where(eq(pointDeVenteRating.pointId, id)),
        db.select({ count: count() }).from(reservation).where(eq(reservation.pointId, id)),
        db
          .select({ count: count() })
          .from(avis)
          .innerJoin(reservation, eq(avis.reservationId, reservation.id))
          .where(eq(reservation.pointId, id)),
      ])

    const availabilityCount = Number(availabilityCountResult[0]?.count ?? 0)
    const tarifsCountNum = Number(tarifsCountResult[0]?.count ?? 0)
    const bouteillesCountNum = Number(bouteillesCountResult[0]?.count ?? 0)
    const ratingsCountNum = Number(ratingsCountResult[0]?.count ?? 0)
    const reservationsTotalNum = Number(reservationsTotalResult[0]?.count ?? 0)
    const avisCountNum = Number(avisCountResult[0]?.count ?? 0)

    // Supprimer toutes les données associées dans l'ordre (respect des clés étrangères).
    // 1. Disponibilités
    if (availabilityCount > 0) {
      await db.delete(disponibilite).where(eq(disponibilite.pointId, id))
    }

    // 2. Tarifs des services
    if (tarifsCountNum > 0) {
      await db.delete(pointDeVenteTarif).where(eq(pointDeVenteTarif.pointDeVenteId, id))
    }

    // 3. Bouteilles (inventaire)
    if (bouteillesCountNum > 0) {
      await db.delete(pointDeVenteBouteille).where(eq(pointDeVenteBouteille.pointDeVenteId, id))
    }

    // 4. Ratings du point de vente
    if (ratingsCountNum > 0) {
      await db.delete(pointDeVenteRating).where(eq(pointDeVenteRating.pointId, id))
    }

    // 5. Avis liés aux réservations de ce point de vente (via reservationId).
    // Les avis sont supprimés avec leurs réservations par la contrainte CASCADE
    // quand le point de vente est supprimé, mais on les supprime explicitement
    // ici pour garantir l'intégrité et éviter les données orphelines.
    if (avisCountNum > 0) {
      const avisIds = await db
        .select({ id: avis.id })
        .from(avis)
        .innerJoin(reservation, eq(avis.reservationId, reservation.id))
        .where(eq(reservation.pointId, id))

      if (avisIds.length > 0) {
        await db.delete(avis).where(inArray(avis.id, avisIds.map((a) => a.id)))
      }
    }

    // 6. Réservations liées à ce point de vente.
    // La contrainte CASCADE sur reservation.pointId les supprimera quand le
    // point de vente sera supprimé, mais on les supprime explicitement ici
    // pour garantir l'intégrité et éviter les données orphelines.
    if (reservationsTotalNum > 0) {
      await db.delete(reservation).where(eq(reservation.pointId, id))
    }

    // 7. Supprimer le point de vente principal.
    await db
      .delete(pointDeVente)
      .where(and(eq(pointDeVente.id, id), eq(pointDeVente.vendorId, user.id)))

    await invalidateOnPointChange(user.id)

    return NextResponse.json({
      success: true,
      message: "Point de vente et toutes ses données associées supprimés avec succès",
      deleted: {
        point: true,
        disponibilites: availabilityCount,
        tarifs: tarifsCountNum,
        bouteilles: bouteillesCountNum,
        ratings: ratingsCountNum,
        avis: avisCountNum,
        reservations: reservationsTotalNum,
      },
    })
  } catch (err) {
    console.error("[depot/delete] error:", err)

    const isDev = !isBuildPhase && process.env.NODE_ENV !== "production"

    let errorMessage = "Erreur lors de la suppression du dépôt"
    let errorDetails: Record<string, unknown> | undefined

    if (isDev && err instanceof Error) {
      errorMessage = err.message
      errorDetails = {
        name: err.name,
        stack: err.stack,
        cause: err.cause,
      }

      const pgError = err as unknown as {
        code?: string
        constraint?: string
        detail?: string
        table?: string
        column?: string
      }
      if (pgError.code) {
        errorDetails.pgCode = pgError.code
        errorDetails.pgConstraint = pgError.constraint
        errorDetails.pgDetail = pgError.detail
        errorDetails.pgTable = pgError.table
        errorDetails.pgColumn = pgError.column

        switch (pgError.code) {
          case "23503":
            errorMessage =
              "Ce point de vente ne peut pas être supprimé : il est référencé par d'autres données."
            break
          case "23505":
            errorMessage = "Conflit de données lors de la suppression."
            break
          case "42P01":
            errorMessage = "Table de base de données introuvable. Migration requise."
            break
          case "42703":
            errorMessage = `Colonne manquante en base: ${pgError.column ?? "inconnue"}. Migration requise.`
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
