import { and, count, desc, eq, gt, inArray, isNull, or } from "drizzle-orm"
import { db } from "@/db"
import {
  avis,
  disponibilite,
  pointDeVente,
  reservation,
  user,
  vendorOnboarding,
} from "@/db/schema"
import type { AvisMine } from "@/lib/avis-shared"
import { errorMessage } from "@/lib/errors"
import { effectiveStatus } from "@/lib/gaz"
import { getDepotRowsByVendorId } from "@/lib/vendor-depot-compat"
import { withTransientRetry } from "@/lib/transient-retry"
import { serverCache, cacheKeys, cacheTags, invalidateOnAvailabilityChange } from "@/lib/server-cache"

export type UserRole = "client" | "vendor" | "admin" | "collaborateur"
export type AvailabilityStatus = "disponible" | "a_confirmer" | "indisponible"
export type AvailabilitySource = "vendeur" | "administration"

// Keep existing VendorDepotDto type (same as before)
export type VendorDepotTarifDto = {
  /** Identifiant DB (permet la mise à jour ciblée à la sauvegarde). */
  id?: string
  brand: string
  format: string
  price: number
  /** false = tarif masqué côté client, toujours visible pour le vendeur. */
  isActive?: boolean
}

export type VendorDepotDto = {
  id: string
  name: string
  district: string
  address: string
  phone: string | null
  brands: string[]
  formats: string[]
  deliveryEnabled: boolean
  deliveryFee: number
  /** Conditions de livraison saisies par le vendeur (facultatif). */
  deliveryDescription: string | null
  exchangeEnabled: boolean
  exchangeFee: number | null
  exchangeBrands: string[]
  exchangeFormats: string[]
  gasSaleEnabled: boolean
  gasSaleFee: number | null
  gasSaleBrands: string[]
  gasSaleFormats: string[]
  consigneEnabled: boolean
  consigneFee: number | null
  consigneBrands: string[]
  consigneFormats: string[]
  /** Tarifs de consignation par marque + grammage. */
  consigneTarifs: VendorDepotTarifDto[]
  /** Tarifs de vente de bouteilles complètes par marque + grammage. */
  gasSaleTarifs: VendorDepotTarifDto[]
  isActive: boolean
  createdAt: string
  updatedAt: string
  // Rating fields
  ratingAverage: number | null
  ratingCount: number
  badge: "none" | "evalue" | "recommande" | "excellent"
  // Nombre de disponibilités rattachées à ce point de vente
  availableCount: number
}

// Keep existing VendorOverviewData type (backward compatible)
export type VendorActivityDto = {
  id: string
  type: "reservation" | "availability"
  title: string
  detail: string
  at: Date
  status: string
}

export type VendorOverviewData = {
  depot: VendorDepotDto | null
  allDepots: VendorDepotDto[] | null
  stats: {
    depotCount: number
    activeAvailabilityCount: number
    reservationCount: number
  }
  activities: VendorActivityDto[]
  hasAnyData: boolean
  /** Erreurs de chargement rencontrées : affichées à l'utilisateur, jamais masquées. */
  loadErrors: string[]
}

// Type du données d'onboarding vendeur (retourné par getVendorOnboarding)
export type VendorOnboardingDto = {
  id: string
  pointName: string
  district: string
  address: string
  phone: string | null
  brands: string[]
  inventory: unknown[]
  status: string
  pointDeVenteId: string | null
  createdAt: Date
}

// NEW: Type for single availability
export type VendorAvailabilityDto = {
  id: string
  pointId: string
  pointName: string | null
  brand: string | null
  format: string | null
  status: string
  effectiveStatus: string
  quantity: number | null
  reservedQuantity: number
  availableQuantity: number | null
  price: number | null
  note: string | null
  phone: string | null
  expiresAt: string | null
  createdAt: string
  updatedAt: string
}

// Get vendor onboarding data by vendorId
export async function getVendorOnboarding(
  vendorId: string
): Promise<VendorOnboardingDto | null> {
  try {
    const [row] = await db
      .select({
        id: vendorOnboarding.id,
        pointName: vendorOnboarding.pointName,
        district: vendorOnboarding.district,
        address: vendorOnboarding.address,
        phone: vendorOnboarding.phone,
        brands: vendorOnboarding.brands,
        inventory: vendorOnboarding.inventory,
        status: vendorOnboarding.status,
        pointDeVenteId: vendorOnboarding.pointDeVenteId,
        createdAt: vendorOnboarding.createdAt,
      })
      .from(vendorOnboarding)
      .where(eq(vendorOnboarding.userId, vendorId))
      .limit(1)

    return row ? (row as VendorOnboardingDto) : null
  } catch (err) {
    console.error("[vendor-dashboard] getVendorOnboarding failed:", errorMessage(err))
    throw err
  }
}

type VendorAvailabilityQueryRow = {
  id: string
  pointId: string
  pointName: string | null
  brand: string | null
  format: string | null
  status: string
  quantity: number | null
  reservedQuantity: number
  price: number | null
  note: string | null
  phone: string | null
  expiresAt: Date | string | null
  createdAt: Date | string
  updatedAt: Date | string
}

function toVendorAvailabilityDto(row: VendorAvailabilityQueryRow): VendorAvailabilityDto {
  // Le driver peut renvoyer les timestamps sous forme de chaînes : on ne
  // suppose jamais qu'ils exposent `.toISOString()`.
  const expiresAt = iso(row.expiresAt)
  const expired = expiresAt != null && new Date(expiresAt).getTime() < Date.now()
  const computedStatus = expired
    ? "indisponible"
    : effectiveStatus(row.status, row.updatedAt)

  return {
    id: row.id,
    pointId: row.pointId,
    pointName: row.pointName,
    brand: row.brand,
    format: row.format,
    status: row.status,
    effectiveStatus: computedStatus,
    quantity: row.quantity,
    reservedQuantity: row.reservedQuantity,
    availableQuantity:
      row.quantity != null ? Math.max(0, row.quantity - row.reservedQuantity) : null,
    price: row.price,
    note: row.note,
    phone: row.phone,
    expiresAt,
    createdAt: isoRequired(row.createdAt),
    updatedAt: isoRequired(row.updatedAt),
  }
}

export type VendorAvailabilityPagination = {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export type VendorAvailabilityPage = {
  items: VendorAvailabilityDto[]
  pagination: VendorAvailabilityPagination
}

function normalizePositiveInteger(value: number, fallback: number, max: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(1, Math.trunc(value)))
}

// Get one paginated page of availabilities for a vendor. The list is never
// loaded in full: only the requested page is fetched from Neon.
export async function getVendorAvailabilitiesPage(
  vendorId: string,
  pageInput: number = 1,
  pageSizeInput: number = 12
): Promise<VendorAvailabilityPage> {
  const page = normalizePositiveInteger(pageInput, 1, 100_000)
  const pageSize = normalizePositiveInteger(pageSizeInput, 12, 100)
  const where = eq(pointDeVente.vendorId, vendorId)

  try {
    const [totalResult, rows] = await Promise.all([
      withTransientRetry(() =>
        db
          .select({ count: count() })
          .from(disponibilite)
          .innerJoin(pointDeVente, eq(disponibilite.pointId, pointDeVente.id))
          .where(where)
      ),
      withTransientRetry(() =>
        db
          .select({
            id: disponibilite.id,
            pointId: disponibilite.pointId,
            pointName: pointDeVente.name,
            brand: disponibilite.brand,
            format: disponibilite.format,
            status: disponibilite.status,
            quantity: disponibilite.quantity,
            reservedQuantity: disponibilite.reservedQuantity,
            price: disponibilite.price,
            note: disponibilite.note,
            phone: disponibilite.phone,
            expiresAt: disponibilite.expiresAt,
            createdAt: disponibilite.createdAt,
            updatedAt: disponibilite.updatedAt,
          })
          .from(disponibilite)
          .innerJoin(pointDeVente, eq(disponibilite.pointId, pointDeVente.id))
          .where(where)
          .orderBy(desc(disponibilite.createdAt))
          .limit(pageSize)
          .offset((page - 1) * pageSize)
      ),
    ])

    const total = Number(totalResult?.[0]?.count ?? 0)
    return {
      items: Array.isArray(rows) ? rows.map(toVendorAvailabilityDto) : [],
      pagination: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
    }
  } catch (err) {
    console.error("[vendor-dashboard] getVendorAvailabilitiesPage failed:", errorMessage(err))
    throw err
  }
}

// iso helper
function iso(value: Date | string | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function isoRequired(value: Date | string): string {
  return iso(value) ?? new Date(0).toISOString()
}

// Get a single vendor depot by vendorId.
// Requête isolée : en cas d'échec (Neon injoignable, timeout, etc.), on
// retourne null au lieu de lever une exception, afin de ne pas faire
// planter la page appelante. L'appelant est responsable de gérer le cas
// depot === null (état dégradé).
export async function getVendorDepot(
  vendorId: string
): Promise<VendorDepotDto | null> {
  try {
    const rows = await getDepotRowsByVendorId(vendorId)
    return rows[0] ?? null
  } catch (err) {
    console.error("[vendor-dashboard] getVendorDepot failed:", errorMessage(err))
    return null
  }
}

// Get all depots for a vendor
export async function getVendorDepots(
  vendorId: string
): Promise<VendorDepotDto[]> {
  try {
    return await getDepotRowsByVendorId(vendorId)
  } catch (err) {
    console.error("[vendor-dashboard] getVendorDepots failed:", errorMessage(err))
    throw err
  }
}

// Count des disponibilités rattachées à un point précis. L'appelant doit
// d'abord avoir vérifié que le point appartient au vendeur connecté.
export async function getDepotAvailabilityCount(depotId: string): Promise<number> {
  try {
    const [result] = await withTransientRetry(() =>
      db
        .select({ count: count() })
        .from(disponibilite)
        .where(eq(disponibilite.pointId, depotId))
    )

    return Number(result?.count ?? 0)
  } catch (err) {
    console.error("[vendor-dashboard] getDepotAvailabilityCount failed:", errorMessage(err))
    throw err
  }
}

// Get vendor overview (backward compatible) - Optimized with caching and parallel queries.
// Chaque requête secondaire est isolée : un échec ne bloque pas les autres onglets ni le reste de la page.
export async function getVendorOverview(
  vendorId: string
): Promise<VendorOverviewData> {
  const cacheKey = cacheKeys.vendorOverview(vendorId)

  // Try cache first
  const cached = serverCache.get<VendorOverviewData>(cacheKey)
  if (cached) return cached

  const loadErrors: string[] = []

  // 1. Dépôts : requête critique mais isolée. Échec non bloquant.
  let allDepots: VendorDepotDto[] = []
  let depot: VendorDepotDto | null = null
  try {
    allDepots = await getVendorDepots(vendorId)
    depot = allDepots[0] ?? null
  } catch (err) {
    console.error("[vendor-dashboard] getVendorDepots failed:", errorMessage(err))
    loadErrors.push("Impossible de charger vos points de vente.")
  }

  // 2. Requêtes secondaires en parallèle, toutes isolées par Promise.allSettled.
  const [
    activeCountResult,
    reservationCountResult,
    reservations,
    availabilities,
  ] = await Promise.allSettled([
    // Nombre de disponibilités actives du vendeur
    db
      .select({ value: count() })
      .from(disponibilite)
      .where(
        and(
          eq(disponibilite.vendorId, vendorId),
          eq(disponibilite.status, "disponible"),
          or(isNull(disponibilite.expiresAt), gt(disponibilite.expiresAt, new Date()))
        )
      ),
    // Nombre total de réservations du vendeur (compteur rapide, indexé)
    db
      .select({ value: count() })
      .from(reservation)
      .where(eq(reservation.vendorId, vendorId)),
    // 5 dernières réservations récentes pour le flux d'activité
    db
      .select({
        id: reservation.id,
        reservationCode: reservation.reservationCode,
        clientName: reservation.clientName,
        brand: reservation.brand,
        format: reservation.format,
        status: reservation.status,
        reservedAt: reservation.reservedAt,
        pointId: reservation.pointId,
      })
      .from(reservation)
      .where(eq(reservation.vendorId, vendorId))
      .orderBy(desc(reservation.reservedAt))
      .limit(5),
    // 5 dernières disponibilités récentes pour le flux d'activité
    // Filtre strict sur le vendor via point_de_vente.vendorId (pas de colonnes manquantes de point_de_vente sélectionnées)
    db
      .select({
        id: disponibilite.id,
        brand: disponibilite.brand,
        format: disponibilite.format,
        status: disponibilite.status,
        updatedAt: disponibilite.updatedAt,
        expiresAt: disponibilite.expiresAt,
        pointName: pointDeVente.name,
      })
      .from(disponibilite)
      .innerJoin(pointDeVente, eq(disponibilite.pointId, pointDeVente.id))
      .where(eq(pointDeVente.vendorId, vendorId))
      .orderBy(desc(disponibilite.createdAt))
      .limit(5),
  ])

  // --- activeAvailabilityCount ---
  let activeAvailabilityCount = 0
  if (activeCountResult.status === "fulfilled") {
    activeAvailabilityCount = activeCountResult.value[0]?.value ?? 0
  } else {
    console.error("[vendor-dashboard] active availability count failed:", errorMessage(activeCountResult.reason))
    loadErrors.push("Le nombre de disponibilités actives est momentanément indisponible.")
  }

  // --- reservationCount ---
  let reservationCount = 0
  if (reservationCountResult.status === "fulfilled") {
    reservationCount = reservationCountResult.value[0]?.value ?? 0
  } else {
    console.error("[vendor-dashboard] reservation count failed:", errorMessage(reservationCountResult.reason))
    loadErrors.push("Le nombre de réservations est momentanément indisponible.")
  }

  // --- Activités (réservations récentes) ---
  let reservationsData: Array<{
    id: string
    reservationCode: string
    clientName: string
    brand: string
    format: string
    status: string
    reservedAt: Date | string
    pointId: string
  }> = []
  if (reservations.status === "fulfilled") {
    reservationsData = reservations.value
  } else {
    console.error("[vendor-dashboard] reservations fetch failed:", errorMessage(reservations.reason))
    loadErrors.push("Les réservations récentes n'ont pas pu être chargées.")
  }

  // --- Activités (disponibilités récentes) ---
  let availabilitiesData: Array<{
    id: string
    brand: string | null
    format: string | null
    status: string
    updatedAt: Date | string
    expiresAt: Date | string | null
    pointName: string | null
  }> = []
  if (availabilities.status === "fulfilled") {
    availabilitiesData = availabilities.value
  } else {
    console.error("[vendor-dashboard] availabilities fetch failed:", errorMessage(availabilities.reason))
    loadErrors.push("Les disponibilités récentes n'ont pas pu être chargées.")
  }

  const activities: VendorActivityDto[] = [
    ...reservationsData.map((row) => ({
      id: `reservation-${row.id}`,
      type: "reservation" as const,
      title: `Réservation ${row.reservationCode}`,
      detail: `${row.clientName} · ${row.brand} ${row.format}`,
      at: new Date(row.reservedAt as Date | string),
      status: row.status,
    })),
    ...availabilitiesData.map((row) => {
      const expiresAt = row.expiresAt
      const expired = expiresAt != null && new Date(expiresAt).getTime() < Date.now()
      const status = expired
        ? "indisponible"
        : effectiveStatus(row.status, row.updatedAt)

      return {
        id: `availability-${row.id}`,
        type: "availability" as const,
        title: `${row.brand ?? "Marque"} ${row.format ?? ""}`.trim(),
        detail: `${row.pointName ?? "Dépôt"} · ${status === "disponible" ? "Disponible" : "Indisponible"}`,
        at: new Date(row.updatedAt as Date | string),
        status,
      }
    }),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 5)

  const result: VendorOverviewData = {
    depot,
    allDepots,
    stats: {
      depotCount: allDepots.length,
      activeAvailabilityCount,
      reservationCount,
    },
    activities,
    hasAnyData:
      Boolean(depot) || availabilitiesData.length > 0 || reservationsData.length > 0,
    loadErrors,
  }

  // Cache for 60 seconds
  serverCache.set(cacheKey, result, { ttlMs: 60_000, tags: [cacheTags.vendors, cacheTags.availabilities, cacheTags.reservations] })

  return result
}

// NEW: Get vendors depots summary for UI
export async function getVendorDepotsSummary(
  vendorId: string
): Promise<{
  depots: VendorDepotDto[]
  totalDepots: number
  activeDepots: number
}> {
  try {
    const depots = await getVendorDepots(vendorId)

    const totalDepots = depots.length
    const activeDepots = depots.filter((d) => d.isActive).length

    return {
      depots,
      totalDepots,
      activeDepots,
    }
  } catch (err) {
    console.error("[vendor-dashboard] getVendorDepotsSummary failed:", errorMessage(err))
    throw err
  }
}

// Get vendor review (for avis page)
export async function getVendorReview(vendorId: string): Promise<AvisMine | null> {
  try {
    const [row] = await db
      .select({
        id: avis.id,
        rating: avis.rating,
        quote: avis.quote,
        status: avis.status,
        createdAt: avis.createdAt,
        updatedAt: avis.updatedAt,
      })
      .from(avis)
      .where(eq(avis.userId, vendorId))
      .orderBy(desc(avis.createdAt))
      .limit(1)

    return row
      ? {
          id: row.id,
          rating: row.rating,
          quote: row.quote,
          status: row.status as AvisMine["status"],
          createdAt: isoRequired(row.createdAt as Date | string),
          updatedAt: isoRequired(row.updatedAt as Date | string),
        }
      : null
  } catch (err) {
    console.error("[vendor-dashboard] getVendorReview failed:", errorMessage(err))
    throw err
  }
}

export type VendorReservationDto = {
  id: string
  reservationCode: string
  clientName: string
  clientPhone: string | null
  pointId: string
  pointName: string | null
  pointDistrict: string | null
  pointAddress: string | null
  brand: string
  format: string
  quantity: number
  amount: number
  amountType: string
  status: string
  reservedAt: string
  expiresAt: string | null
  collectedAt: string | null
  cancelledAt: string | null
  depotAmount: number | null
  reservationFee: number | null
  deliveryFee: number | null
  gasPrice: number | null
  exchangeFee: number | null
  gasSaleFee: number | null
  deliveryMode: "pickup" | "delivery" | null
  cancellationDeadline: string | null
}

export type VendorProfileDto = {
  id: string
  name: string | null
  email: string | null
  phoneNumber: string | null
  image: string | null
  role: string | null
  emailVerified: boolean | null
  lastLoginAt: string | null
  createdAt: string | null
}

export async function getVendorReservations(
  vendorId: string,
  limit = 50,
  offset = 0
): Promise<{
  reservations: VendorReservationDto[]
  total: number
  hasMore: boolean
}> {
  try {
    const now = new Date()

    const [totalResult, rows] = await Promise.all([
      db
        .select({ value: count() })
        .from(reservation)
        .where(eq(reservation.vendorId, vendorId)),
      db
        .select({
          id: reservation.id,
          reservationCode: reservation.reservationCode,
          clientName: reservation.clientName,
          clientPhone: reservation.clientPhone,
          pointId: reservation.pointId,
          brand: reservation.brand,
          format: reservation.format,
          quantity: reservation.quantity,
          amount: reservation.amount,
          amountType: reservation.amountType,
          status: reservation.status,
          reservedAt: reservation.reservedAt,
          expiresAt: reservation.expiresAt,
          collectedAt: reservation.collectedAt,
          cancelledAt: reservation.cancelledAt,
          depotAmount: reservation.depotAmount,
          reservationFee: reservation.reservationFee,
          deliveryFee: reservation.deliveryFee,
          gasPrice: reservation.gasPrice,
          exchangeFee: reservation.exchangeFee,
          gasSaleFee: reservation.gasSaleFee,
          deliveryMode: reservation.deliveryMode,
          cancellationDeadline: reservation.cancellationDeadline,
          pointName: pointDeVente.name,
          pointDistrict: pointDeVente.district,
          pointAddress: pointDeVente.address,
        })
        .from(reservation)
        .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
        .where(eq(reservation.vendorId, vendorId))
        .orderBy(desc(reservation.reservedAt))
        .limit(Math.max(limit, 1))
        .offset(Math.max(offset, 0)),
    ])

    const total = Number(totalResult[0]?.value ?? 0)
    const hasMore = total > offset + rows.length

    return {
      reservations: rows.map((row) => ({
        id: row.id,
        reservationCode: row.reservationCode,
        clientName: row.clientName,
        clientPhone: row.clientPhone ?? null,
        pointId: row.pointId,
        pointName: row.pointName ?? null,
        pointDistrict: row.pointDistrict ?? null,
        pointAddress: row.pointAddress ?? null,
        brand: row.brand,
        format: row.format,
        quantity: row.quantity,
        amount: row.amount,
        amountType: row.amountType,
        status: row.status,
        reservedAt: isoRequired(row.reservedAt),
        expiresAt: iso(row.expiresAt),
        collectedAt: iso(row.collectedAt),
        cancelledAt: iso(row.cancelledAt),
        depotAmount: row.depotAmount ?? null,
        reservationFee: row.reservationFee ?? null,
        deliveryFee: row.deliveryFee ?? null,
        gasPrice: row.gasPrice ?? null,
        exchangeFee: row.exchangeFee ?? null,
        gasSaleFee: row.gasSaleFee ?? null,
        deliveryMode: (row.deliveryMode as "pickup" | "delivery" | null) ?? null,
        cancellationDeadline: row.cancellationDeadline ? isoRequired(row.cancellationDeadline) : null,
      })),
      total,
      hasMore,
    }
  } catch (err) {
    console.error("[vendor-dashboard] getVendorReservations failed:", errorMessage(err))
    throw err
  }
}

export async function getVendorProfile(vendorId: string): Promise<VendorProfileDto | null> {
  try {
    const [row] = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        image: user.image,
        role: user.role,
        emailVerified: user.emailVerified,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.id, vendorId))
      .limit(1)

    if (!row) return null

    return {
      ...row,
      lastLoginAt: iso(row.lastLoginAt),
      createdAt: iso(row.createdAt),
    }
  } catch (err) {
    console.error("[vendor-dashboard] getVendorProfile failed:", errorMessage(err))
    throw err
  }
}

export async function getVendorPointIds(vendorId: string): Promise<string[]> {
  try {
    const rows = await withTransientRetry(async () => {
      return await db
        .select({ id: pointDeVente.id })
        .from(pointDeVente)
        .where(eq(pointDeVente.vendorId, vendorId))
    })

    if (!rows || !Array.isArray(rows)) {
      console.warn("[vendor-dashboard] getVendorPointIds returned null/undefined")
      return []
    }

    return rows.map((row) => row.id)
  } catch (err) {
    console.error("[vendor-dashboard] getVendorPointIds failed:", errorMessage(err))
    throw err
  }
}

export async function reservationBelongsToVendor(
  reservationId: string,
  vendorId: string
): Promise<boolean> {
  try {
    const pointIds = await getVendorPointIds(vendorId)
    const conditions = [eq(reservation.id, reservationId), eq(reservation.vendorId, vendorId)]
    if (pointIds.length > 0) {
      conditions.push(inArray(reservation.pointId, pointIds))
    }
    const [row] = await db
      .select({ id: reservation.id })
      .from(reservation)
      .where(and(...conditions))
      .limit(1)
    return Boolean(row)
  } catch (err) {
    console.error("[vendor-dashboard] reservationBelongsToVendor failed:", errorMessage(err))
    throw err
  }
}
