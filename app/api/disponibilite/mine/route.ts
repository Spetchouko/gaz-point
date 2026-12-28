import { randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { and, count, desc, eq, inArray, or } from "drizzle-orm"
import { db } from "@/db"
import {
  brand,
  disponibilite,
  pointDeVente,
  pointDeVenteBouteille,
  vendorOnboarding,
} from "@/db/schema"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import { normalizeCatalogValue } from "@/lib/vendor-catalog"
import { invalidateOnAvailabilityChange } from "@/lib/server-cache"

/** Statuts métier autorisés à la création (cf. AvailabilityStatus du schéma). */
const VALID_STATUSES = ["disponible", "a_confirmer", "indisponible"] as const
type ValidStatus = (typeof VALID_STATUSES)[number]

function parsePage(value: string | null, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

/**
 * GET /api/disponibilite/mine
 *
 * Liste paginée des disponibilités du vendeur connecté, jointes à leur point
 * de vente (pointName / pointDistrict / pointAddress) pour l'affichage.
 *
 * Propriété : la disponibilité appartient au vendeur si elle porte son
 * `vendor_id` OU si son point de vente lui appartient (les anciennes lignes
 * ont un `vendor_id` NULL après une suppression de compte).
 */
export async function GET(req: NextRequest) {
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

    const { searchParams } = new URL(req.url)
    const page = parsePage(searchParams.get("page"), 1)
    const pageSize = Math.min(200, parsePage(searchParams.get("pageSize"), 100))

    const points = await db
      .select({ id: pointDeVente.id })
      .from(pointDeVente)
      .where(eq(pointDeVente.vendorId, user.id))

    const pointIds = points.map((point) => point.id)
    const ownership =
      pointIds.length > 0
        ? or(eq(disponibilite.vendorId, user.id), inArray(disponibilite.pointId, pointIds))
        : eq(disponibilite.vendorId, user.id)

    const [totalResult] = await db
      .select({ value: count() })
      .from(disponibilite)
      .where(ownership)
    const total = Number(totalResult?.value ?? 0)

    const disponibilites = await db
      .select({
        id: disponibilite.id,
        pointId: disponibilite.pointId,
        vendorId: disponibilite.vendorId,
        status: disponibilite.status,
        note: disponibilite.note,
        quantity: disponibilite.quantity,
        reservedQuantity: disponibilite.reservedQuantity,
        price: disponibilite.price,
        format: disponibilite.format,
        brand: disponibilite.brand,
        weightKg: disponibilite.weightKg,
        expiresAt: disponibilite.expiresAt,
        phone: disponibilite.phone,
        reportedBy: disponibilite.reportedBy,
        reportedByName: disponibilite.reportedByName,
        source: disponibilite.source,
        delivery: disponibilite.delivery,
        exchange: disponibilite.exchange,
        gasSale: disponibilite.gasSale,
        createdAt: disponibilite.createdAt,
        updatedAt: disponibilite.updatedAt,
        // Jointure : nom, quartier et adresse affichés sur la carte.
        pointName: pointDeVente.name,
        pointDistrict: pointDeVente.district,
        pointAddress: pointDeVente.address,
      })
      .from(disponibilite)
      .leftJoin(pointDeVente, eq(disponibilite.pointId, pointDeVente.id))
      .where(ownership)
      .orderBy(desc(disponibilite.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    return NextResponse.json({
      disponibilites,
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    })
  } catch (err) {
    console.error("[disponibilite/mine] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des disponibilités" },
      { status: 500 }
    )
  }
}

/**
 * POST /api/disponibilite/mine
 *
 * Crée (ou met à jour) une disponibilité du vendeur. Conserve la cohérence de
 * l'inventaire : table `brand`, table `point_de_vente_bouteille` et inventaire
 * d'onboarding sont mis à jour dans la même requête.
 */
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
      pointId?: string
      brand?: string
      format?: string
      status?: string
      quantity?: number
      price?: number
      note?: string
    } | null

    const brandName = body?.brand?.trim()
    const format = body?.format?.trim()
    const status = (body?.status ?? "disponible") as string

    if (!body?.pointId || !brandName || !format) {
      return NextResponse.json(
        { error: "Dépôt, marque et format sont requis" },
        { status: 400 }
      )
    }
    if (brandName.length > 50 || format.length > 30) {
      return NextResponse.json(
        { error: "La marque ou le format est trop long" },
        { status: 400 }
      )
    }
    if (!(VALID_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json(
        { error: "Statut invalide (disponible, à confirmer, indisponible)" },
        { status: 400 }
      )
    }

    const quantity =
      status === "disponible" ? Number(body.quantity) : body.quantity ?? null
    if (
      status === "disponible" &&
      (!Number.isInteger(quantity) || (quantity as number) < 1)
    ) {
      return NextResponse.json(
        { error: "Une quantité valide est obligatoire" },
        { status: 400 }
      )
    }

    const [point] = await db
      .select({
        id: pointDeVente.id,
        vendorId: pointDeVente.vendorId,
        brands: pointDeVente.brands,
        formats: pointDeVente.formats,
      })
      .from(pointDeVente)
      .where(eq(pointDeVente.id, body.pointId))
      .limit(1)

    if (!point || point.vendorId !== user.id) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const brandKey = normalizeCatalogValue(brandName)
    const formatKey = normalizeCatalogValue(format)

    // Ajoute automatiquement la marque/format au catalogue du dépôt si absent.
    const depotBrands = [...(point.brands ?? [])]
    const depotFormats = [...(point.formats ?? [])]
    let depotUpdated = false

    if (!depotBrands.some((item) => normalizeCatalogValue(item) === brandKey)) {
      depotBrands.push(brandName)
      depotUpdated = true
    }
    if (!depotFormats.some((item) => normalizeCatalogValue(item) === formatKey)) {
      depotFormats.push(format)
      depotUpdated = true
    }

    if (depotUpdated) {
      await db
        .update(pointDeVente)
        .set({ brands: depotBrands, formats: depotFormats, updatedAt: new Date() })
        .where(eq(pointDeVente.id, point.id))
    }

    const [existing] = await db
      .select({ id: disponibilite.id })
      .from(disponibilite)
      .where(
        and(
          eq(disponibilite.pointId, point.id),
          eq(disponibilite.brand, brandName),
          eq(disponibilite.format, format)
        )
      )
      .limit(1)

    const [savedAvailability] = existing
      ? await db
          .update(disponibilite)
          .set({
            status,
            quantity: quantity ?? null,
            note: body.note?.trim() || null,
            vendorId: user.id,
            source: "vendeur",
            reportedBy: user.id,
            reportedByName: user.name ?? "Vendeur",
            updatedAt: new Date(),
          })
          .where(eq(disponibilite.id, existing.id))
          .returning()
      : await db
          .insert(disponibilite)
          .values({
            id: randomUUID(),
            pointId: point.id,
            vendorId: user.id,
            brand: brandName,
            format,
            status,
            quantity: quantity ?? null,
            price: body.price ?? null,
            note: body.note?.trim() || null,
            source: "vendeur",
            reportedBy: user.id,
            reportedByName: user.name ?? "Vendeur",
          })
          .returning()

    // Conserve la référence marque + grammage et la quantité réelle du dépôt.
    const [existingBrand] = await db
      .select({ id: brand.id })
      .from(brand)
      .where(eq(brand.nameKey, brandKey))
      .limit(1)

    const brandId =
      existingBrand?.id ??
      (
        await db
          .insert(brand)
          .values({
            id: randomUUID(),
            name: brandName,
            nameKey: brandKey,
          })
          .onConflictDoNothing()
          .returning()
      )[0]?.id

    if (brandId) {
      await db
        .insert(pointDeVenteBouteille)
        .values({
          id: randomUUID(),
          pointDeVenteId: point.id,
          brandId,
          format,
          quantity: quantity ?? 0,
        })
        .onConflictDoUpdate({
          target: [
            pointDeVenteBouteille.pointDeVenteId,
            pointDeVenteBouteille.brandId,
            pointDeVenteBouteille.format,
          ],
          set: {
            quantity: quantity ?? 0,
            updatedAt: new Date(),
          },
        })
    }

    const [onboarding] = await db
      .select({ inventory: vendorOnboarding.inventory })
      .from(vendorOnboarding)
      .where(eq(vendorOnboarding.userId, user.id))
      .limit(1)

    if (onboarding) {
      const inventory = (onboarding.inventory ?? []).filter(
        (entry) =>
          normalizeCatalogValue(entry.brand) !== brandKey ||
          normalizeCatalogValue(entry.format) !== formatKey
      )
      inventory.push({
        brand: brandName,
        format,
        quantity: quantity ?? 0,
      })

      await db
        .update(vendorOnboarding)
        .set({ inventory, updatedAt: new Date() })
        .where(eq(vendorOnboarding.userId, user.id))
    }

    // Invalide le cache de recherche pour que la nouvelle ligne soit visible.
    await invalidateOnAvailabilityChange(user.id)

    return NextResponse.json(
      { disponibilite: savedAvailability, created: !existing },
      { status: existing ? 200 : 201 }
    )
  } catch (err) {
    console.error("[disponibilite/create] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la création de la disponibilité" },
      { status: 500 }
    )
  }
}
