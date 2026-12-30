import { NextRequest, NextResponse } from "next/server"
import { and, desc, ilike, inArray, or, eq, sql, count, isNull, gt } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { disponibilite, pointDeVente, trafficEvent } from "@/db/schema"
import type { PointDeVenteBadge } from "@/db/schema"
import { isStale } from "@/lib/gaz"
import { gasBrandMatches, gasFormatVariations, normalizeGasFormat, resolveOfficialGasBrand } from "@/lib/gas-brands"
import { calculateDistanceKm } from "@/lib/distance"
import { serverCache, cacheKeys } from "@/lib/server-cache"
import { getActiveVendorIds } from "@/lib/vendor-access"
import { serviceMatchesCriteria } from "@/lib/search-service-matching"
import { withTransientRetry } from "@/lib/transient-retry"
import type { SQL } from "drizzle-orm"

const SEARCH_CACHE_TTL_MS = 5_000 // 5 secondes max : les disponibilités doivent être fraîches

// Rayon de recherche par défaut et rayon maximal d'élargissement (en mètres).
const DEFAULT_RADIUS_METERS = 3000
const MAX_EXPANDED_RADIUS_METERS = 20_000

// Nombre maximal de points de vente chargés en mémoire pour une recherche.
const MAX_POINTS_PER_SEARCH = 500

function rowsOf(result: unknown): Record<string, unknown>[] {
  const rows = (result as { rows?: unknown } | null)?.rows
  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []
}

type SearchResult = {
  id: string
  name: string
  district: string | null
  address: string | null
  phone: string | null
  brands: string[] | null
  formats: string[] | null
  status: string | null
  note: string | null
  quantity: number | null
  price: number | null
  format: string | null
  brand: string | null
  expiresAt: Date | null
  updatedAt: Date | null
  updatedBy: string | null
  source: string | null
  stale: boolean
  expired: boolean
  disponibiliteId: string
  hasDelivery: boolean
  hasExchange: boolean
  hasGasSale: boolean
  deliveryFee: number | null
  distanceKm: number | null
  latitude: number | null
  longitude: number | null
  // Rating fields
  ratingAverage: number | null // stored as x100 (e.g., 450 = 4.5)
  ratingCount: number
  badge: "none" | "evalue" | "recommande" | "excellent"
}

/**
 * Service alternatif proposé par un point de vente quand aucune disponibilité
 * classique n'est trouvée pour la marque + grammage recherchés.
 */
type AlternativeService = {
  type: "consigne" | "exchange" | "gas_sale"
  label: string
  brand: string
  format: string
  price: number | null
}

type Alternative = {
  id: string
  name: string
  district: string | null
  address: string | null
  phone: string | null
  services: AlternativeService[]
  distanceKm: number | null
  latitude: number | null
  longitude: number | null
  ratingAverage: number | null
  ratingCount: number
  badge: "none" | "evalue" | "recommande" | "excellent"
}

/**
 * Détermine si la recherche est "large" (aucun critère de filtre marque/format)
 * Dans ce cas, on veut afficher tous les points actifs même sans disponibilité.
 */
function isBroadSearch(brand: string | null, format: string | null, zone: string | null): boolean {
  return !brand && !format && !zone
}

/**
 * Récupère les points de vente avec fallback sur les services (échange/vente)
 * quand aucune disponibilité n'est trouvée.
 */
async function fetchPointsWithFallback(
  pointConditions: SQL[],
  brand: string | null,
  format: string | null,
  zone: string | null,
  page: number,
  pageSize: number,
  offset: number,
  hasGeolocation: boolean,
  userLat: number | null,
  userLng: number | null,
  radiusMeters: number | null,
  activeVendorIds: Set<string>,
) {
  // 1. D'abord, récupérer les points actifs (pas de limite côté SQL : toutes
  // les disponibilités doivent pouvoir être trouvées, indépendamment de la
  // pagination des résultats).
  // Requête défensive : SELECT * via db.execute pour éviter toute erreur
  // "column does not exist" sur les colonnes non migrées de Neon.
  const allPointsRaw = await withTransientRetry(() =>
    db.execute(sql`select * from point_de_vente where ${and(...pointConditions)} order by updated_at desc limit ${MAX_POINTS_PER_SEARCH}`)
  )

  const allPoints = rowsOf(allPointsRaw).map((row) => ({
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    district: typeof row.district === "string" ? row.district : null,
    address: typeof row.address === "string" ? row.address : null,
    phone: typeof row.phone === "string" ? row.phone : null,
    latitude: typeof row.latitude === "number" ? row.latitude : null,
    longitude: typeof row.longitude === "number" ? row.longitude : null,
    brands: Array.isArray(row.brands) ? row.brands.filter((b): b is string => typeof b === "string") : null,
    formats: Array.isArray(row.formats) ? row.formats.filter((f): f is string => typeof f === "string") : null,
    deliveryEnabled: Boolean(row.delivery_enabled),
    deliveryFee: row.delivery_fee == null ? null : Number(row.delivery_fee),
    exchangeEnabled: Boolean(row.exchange_enabled),
    exchangeBrands: Array.isArray(row.exchange_brands) ? row.exchange_brands : null,
    exchangeFormats: Array.isArray(row.exchange_formats) ? row.exchange_formats : null,
    consigneEnabled: Boolean(row.consigne_enabled),
    consigneBrands: Array.isArray(row.consigne_brands) ? row.consigne_brands : null,
    consigneFormats: Array.isArray(row.consigne_formats) ? row.consigne_formats : null,
    gasSaleEnabled: Boolean(row.gas_sale_enabled),
    gasSaleBrands: Array.isArray(row.gas_sale_brands) ? row.gas_sale_brands : null,
    gasSaleFormats: Array.isArray(row.gas_sale_formats) ? row.gas_sale_formats : null,
    ratingAverage: row.rating_average == null ? null : Number(row.rating_average),
    ratingCount: row.rating_count == null ? 0 : Number(row.rating_count),
    badge: (row.badge as PointDeVenteBadge ?? "none"),
    vendorId: typeof row.vendor_id === "string" ? row.vendor_id : null,
  }))

  if (allPoints.length === 0) {
    return { points: [], results: [] as SearchResult[], totalCount: 0, totalPages: 0, usedFallback: false }
  }

  const pointIds = allPoints.map((p) => p.id)
  const pointById = new Map(allPoints.map((p) => [p.id, p]))

  // 2. Construire les conditions pour les disponibilités
  const dispoConditions: SQL[] = [inArray(disponibilite.pointId, pointIds)]

  // Seuls les vendeurs ayant un accès actif (abonnement ou promotion) et un
  // compte non suspendu peuvent voir leurs disponibilités publiées.
  if (activeVendorIds.size > 0) {
    dispoConditions.push(inArray(disponibilite.vendorId, [...activeVendorIds]))
  } else {
    // Aucun vendeur éligible : aucune disponibilité ne doit être affichée.
    dispoConditions.push(sql`1 = 0`)
  }

  if (brand) {
    const officialBrand = resolveOfficialGasBrand(brand)
    if (officialBrand && officialBrand !== brand) {
      dispoConditions.push(
        or(
          ilike(disponibilite.brand, `%${brand}%`),
          ilike(disponibilite.brand, `%${officialBrand}%`),
        ) as SQL
      )
    } else {
      dispoConditions.push(ilike(disponibilite.brand, `%${brand}%`))
    }
  }
  if (format) {
    const formatVariants = gasFormatVariations(format)
    if (formatVariants.length > 0) {
      dispoConditions.push(inArray(disponibilite.format, formatVariants))
    }
  }

  // Toujours filtrer par status "disponible" et non expiré
  dispoConditions.push(eq(disponibilite.status, "disponible"))
  const notExpired = or(isNull(disponibilite.expiresAt), gt(disponibilite.expiresAt, new Date()))
  dispoConditions.push(notExpired as SQL)

  // 3. Compter le total de disponibilités pour la pagination
  const totalCountResult = await db
    .select({ count: count() })
    .from(disponibilite)
    .where(and(...dispoConditions))
  const totalCount = Number(totalCountResult[0]?.count ?? 0)

  // 4. Récupérer les disponibilités paginées
  const reports = (await db
    .select({
      id: disponibilite.id,
      vendorId: disponibilite.vendorId,
      pointId: disponibilite.pointId,
      status: disponibilite.status,
      note: disponibilite.note,
      quantity: disponibilite.quantity,
      price: disponibilite.price,
      format: disponibilite.format,
      brand: disponibilite.brand,
      expiresAt: disponibilite.expiresAt,
      createdAt: disponibilite.createdAt,
      reportedByName: disponibilite.reportedByName,
      source: disponibilite.source,
      delivery: disponibilite.delivery,
      exchange: disponibilite.exchange,
      consigne: disponibilite.consigne,
      gasSale: disponibilite.gasSale,
    })
    .from(disponibilite)
    .where(and(...dispoConditions))
    .orderBy(desc(disponibilite.createdAt))
    .limit(pageSize)
    .offset(offset)) as unknown as Array<{
    id: string
    vendorId: string | null
    pointId: string
    status: string
    note: string | null
    quantity: number | null
    price: number | null
    format: string | null
    brand: string | null
    expiresAt: Date | null
    createdAt: Date
    reportedByName: string | null
    source: string | null
    delivery: boolean
    exchange: boolean
    consigne: boolean
    gasSale: boolean
  }>

  const now = new Date()
  const resultsWithDispo: SearchResult[] = []
  const pointsWithDispo = new Set<string>()

  for (const report of reports) {
    const point = pointById.get(report.pointId)
    if (!point) continue

    if (brand && !gasBrandMatches(report.brand, brand)) continue
    if (format && normalizeGasFormat(report.format) !== normalizeGasFormat(format)) continue

    const expired = report.expiresAt != null && new Date(report.expiresAt).getTime() < now.getTime()
    if (expired) continue

    const status = "disponible"
    pointsWithDispo.add(report.pointId)

    resultsWithDispo.push({
      id: report.id,
      name: point.name,
      district: point.district,
      address: point.address,
      phone: point.phone,
      brands: point.brands,
      formats: point.formats,
      status,
      note: report.note ?? null,
      quantity: report.quantity ?? null,
      price: report.price ?? null,
      format: report.format ?? null,
      brand: report.brand ?? null,
      expiresAt: report.expiresAt ?? null,
      updatedAt: report.createdAt ?? null,
      updatedBy: report.reportedByName ?? null,
      source: report.source ?? null,
      stale: isStale(report.createdAt),
      expired,
      disponibiliteId: report.id,
      hasDelivery: Boolean(point.deliveryEnabled || report.delivery),
      // La consigne est une forme d'échange de bouteilles : on l'inclut
      // dans hasExchange pour qu'elle s'affiche sur les cartes de résultats.
      hasExchange: Boolean(
        point.exchangeEnabled ||
          point.consigneEnabled ||
          report.exchange ||
          report.consigne
      ),
      hasGasSale: Boolean(point.gasSaleEnabled || report.gasSale),
      deliveryFee: point.deliveryEnabled ? point.deliveryFee ?? null : null,
      distanceKm: null,
      latitude: point.latitude ?? null,
      longitude: point.longitude ?? null,
      // Rating fields
      ratingAverage: point.ratingAverage ?? null,
      ratingCount: point.ratingCount ?? 0,
      badge: (point.badge ?? "none") as PointDeVenteBadge,
    })
  }

  // 5. Si recherche large (aucun critère) ET qu'on a des points sans dispo,
  // les ajouter au résultat (sans info de dispo spécifique)
  let results: SearchResult[] = [...resultsWithDispo]
  let usedFallback = false
  let fallbackTotal = 0
  let broadTotal = 0

  /**
   * Transforme un point de vente (sans disponibilité spécifique) en résultat.
   */
  function pointToSearchResultPublic(point: (typeof allPoints)[number], note: string | null): SearchResult {
    return {
      id: point.id,
      name: point.name,
      district: point.district,
      address: point.address,
      phone: point.phone,
      brands: point.brands,
      formats: point.formats,
      status: null,
      note,
      quantity: null,
      price: null,
      format: null,
      brand: null,
      expiresAt: null,
      updatedAt: null,
      updatedBy: null,
      source: null,
      stale: false,
      expired: false,
      disponibiliteId: "",
      hasDelivery: Boolean(point.deliveryEnabled),
      // La consigne est une forme d'échange de bouteilles : on l'inclut
      // dans hasExchange pour qu'elle s'affiche sur les cartes de résultats.
      hasExchange: Boolean(
        point.exchangeEnabled || point.consigneEnabled
      ),
      hasGasSale: Boolean(point.gasSaleEnabled),
      deliveryFee: point.deliveryEnabled ? point.deliveryFee ?? null : null,
      distanceKm: null,
      latitude: point.latitude ?? null,
      longitude: point.longitude ?? null,
      // Rating fields
      ratingAverage: point.ratingAverage ?? null,
      ratingCount: point.ratingCount ?? 0,
      badge: (point.badge ?? "none") as PointDeVenteBadge,
    }
  }

  // 5. Toujours inclure les points qui proposent des services pertinents,
  // même lorsqu'ils n'ont aucune disponibilité de gaz correspondante.
  // Un point avec disponibilité apparaît avec sa dispo ; un point sans
  // dispo mais avec services apparaît avec ses services uniquement.
  // Pas de doublons : un point n'apparaît qu'une fois.

  // Construire les résultats sans dispo mais avec services pertinents.
  const pointsWithoutDispo = allPoints.filter(
    (p) =>
      !pointsWithDispo.has(p.id) &&
      serviceMatchesCriteria(p, brand, format).matches
  )
  const pointsWithoutDispoResults = pointsWithoutDispo.map((p) => {
    const services = []
    if (p.exchangeEnabled) services.push("Échange de bouteille")
    if (p.consigneEnabled) services.push("Consigne de bouteille")
    if (p.gasSaleEnabled) services.push("Vente bouteille chargée")
    if (p.deliveryEnabled) services.push("Livraison à domicile")
    return pointToSearchResultPublic(
      p,
      services.length > 0 ? "Services disponibles : " + services.join(" / ") : null
    )
  })

  const combinedResults = [...resultsWithDispo, ...pointsWithoutDispoResults]
  const combinedTotal = combinedResults.length

  if (isBroadSearch(brand, format, zone)) {
    // Recherche large : pagination en mémoire du jeu combiné.
    broadTotal = combinedTotal
    results = combinedResults.slice(offset, offset + pageSize)
  } else {
    // Recherche filtrée : pagination en mémoire du jeu combiné.
    results = combinedResults.slice(offset, offset + pageSize)
    usedFallback = pointsWithoutDispoResults.length > 0
    fallbackTotal = combinedTotal
  }

  // Calculer les distances à vol d'oiseau si géolocalisation disponible
  if (hasGeolocation && userLat != null && userLng != null) {
    for (const result of results) {
      if (result.latitude != null && result.longitude != null) {
        result.distanceKm = calculateDistanceKm(
          userLat,
          userLng,
          result.latitude,
          result.longitude,
        )
      }
    }
  }

  // Trier par distance si géolocalisation
  const hasDistances = results.some((r) => r.distanceKm != null)
  if (hasGeolocation && hasDistances) {
    results.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))
  }

  // Filtrer géographiquement côté serveur selon le rayon de recherche.
  // Les points sans coordonnées sont conservés (ils restent utilisables en liste).
  let radiusUsed = radiusMeters ?? DEFAULT_RADIUS_METERS
  let beyondRadiusCount = 0
  if (hasGeolocation && radiusMeters != null) {
    const radiusKm = (radiusMeters ?? DEFAULT_RADIUS_METERS) / 1000
    const withinRadius = results.filter(
      (r) => r.distanceKm == null || r.distanceKm <= radiusKm,
    )
    beyondRadiusCount = results.length - withinRadius.length
    // Si aucun résultat dans le rayon initial, élargir progressivement jusqu'à
    // un rayon maximal raisonnable (20 km) pour ne pas laisser une page vide.
    if (withinRadius.length === 0 && (radiusMeters ?? DEFAULT_RADIUS_METERS) < MAX_EXPANDED_RADIUS_METERS) {
      const expanded = results.filter(
        (r) => r.distanceKm == null || r.distanceKm <= MAX_EXPANDED_RADIUS_METERS / 1000,
      )
      if (expanded.length > 0) {
        radiusUsed = MAX_EXPANDED_RADIUS_METERS
        beyondRadiusCount = results.length - expanded.length
        results.splice(0, results.length, ...expanded)
      }
    } else {
      results.splice(0, results.length, ...withinRadius)
    }
  }

  // Pour la pagination :
  // - recherche large : total = combiné, déjà paginé en mémoire
  // - fallback : total = nombre d'alternatives (déjà paginé en mémoire)
  // - sinon : total = nombre de dispo (pagination SQL)
  const effectiveTotalCount = isBroadSearch(brand, format, zone)
    ? broadTotal
    : usedFallback
      ? fallbackTotal
      : totalCount
  const effectiveTotalPages = Math.ceil(effectiveTotalCount / pageSize)

  return {
    points: allPoints,
    results,
    totalCount: effectiveTotalCount,
    totalPages: effectiveTotalPages,
    usedFallback,
    radiusUsed,
    beyondRadiusCount,
  }
}

/**
 * Quand aucune disponibilité classique n'est trouvée, cherche les points de
 * vente proposant un service compatible (échange / consigne / vente de
 * bouteille chargée) pour la marque ET le grammage recherchés.
 *
 * Les services ne sont retenus que s'ils sont activés ET configurés avec la
 * marque et le grammage exacts recherchés. Les tarifs proviennent des champs
 * de frais forfaitaires déjà enregistrés sur le point de vente (aucun tarif
 * n'est inventé).
 */
async function fetchAlternatives(
  pointConditions: SQL[],
  brand: string | null,
  format: string | null,
  activeVendorIds: Set<string>,
): Promise<Alternative[]> {
  if (!brand || !format) {
    return []
  }

  // Seuls les vendeurs éligibles (abonnement/promo actif, compte non suspendu)
  // peuvent apparaître en alternative. Aucun vendeur non éligible par défaut.
  const vendorCondition =
    activeVendorIds.size > 0
      ? inArray(pointDeVente.vendorId, [...activeVendorIds])
      : sql`1 = 0`

  const serviceCondition = sql`
    (${pointDeVente.exchangeEnabled}
      AND ${pointDeVente.exchangeBrands} @> ARRAY[${brand}]::text[]
      AND ${pointDeVente.exchangeFormats} @> ARRAY[${format}]::text[])
    OR (${pointDeVente.consigneEnabled}
      AND ${pointDeVente.consigneBrands} @> ARRAY[${brand}]::text[]
      AND ${pointDeVente.consigneFormats} @> ARRAY[${format}]::text[])
    OR (${pointDeVente.gasSaleEnabled}
      AND ${pointDeVente.gasSaleBrands} @> ARRAY[${brand}]::text[]
      AND ${pointDeVente.gasSaleFormats} @> ARRAY[${format}]::text[])
  `

  const points = (await db
    .select({
      id: pointDeVente.id,
      name: pointDeVente.name,
      district: pointDeVente.district,
      address: pointDeVente.address,
      phone: pointDeVente.phone,
      latitude: pointDeVente.latitude,
      longitude: pointDeVente.longitude,
      exchangeEnabled: pointDeVente.exchangeEnabled,
      exchangeFee: pointDeVente.exchangeFee,
      exchangeBrands: pointDeVente.exchangeBrands,
      exchangeFormats: pointDeVente.exchangeFormats,
      consigneEnabled: pointDeVente.consigneEnabled,
      consigneFee: pointDeVente.consigneFee,
      consigneBrands: pointDeVente.consigneBrands,
      consigneFormats: pointDeVente.consigneFormats,
      gasSaleEnabled: pointDeVente.gasSaleEnabled,
      gasSaleFee: pointDeVente.gasSaleFee,
      gasSaleBrands: pointDeVente.gasSaleBrands,
      gasSaleFormats: pointDeVente.gasSaleFormats,
      ratingAverage: pointDeVente.ratingAverage,
      ratingCount: pointDeVente.ratingCount,
      badge: pointDeVente.badge,
    })
    .from(pointDeVente)
    .where(and(...pointConditions, serviceCondition, vendorCondition))
    .limit(20)) as unknown as Array<{
    id: string
    name: string
    district: string | null
    address: string | null
    phone: string | null
    latitude: number | null
    longitude: number | null
    exchangeEnabled: boolean
    exchangeFee: number | null
    exchangeBrands: string[] | null
    exchangeFormats: string[] | null
    consigneEnabled: boolean
    consigneFee: number | null
    consigneBrands: string[] | null
    consigneFormats: string[] | null
    gasSaleEnabled: boolean
    gasSaleFee: number | null
    gasSaleBrands: string[] | null
    gasSaleFormats: string[] | null
    ratingAverage: number | null
    ratingCount: number
    badge: PointDeVenteBadge
  }>

  const alternatives: Alternative[] = []

  for (const point of points) {
    const services: AlternativeService[] = []

    if (
      point.exchangeEnabled &&
      point.exchangeBrands?.includes(brand) &&
      point.exchangeFormats?.includes(format)
    ) {
      services.push({
        type: "exchange",
        label: "Échange de bouteille",
        brand,
        format,
        price: point.exchangeFee ?? null,
      })
    }

    if (
      point.consigneEnabled &&
      point.consigneBrands?.includes(brand) &&
      point.consigneFormats?.includes(format)
    ) {
      services.push({
        type: "consigne",
        label: "Consigne de bouteille",
        brand,
        format,
        price: point.consigneFee ?? null,
      })
    }

    if (
      point.gasSaleEnabled &&
      point.gasSaleBrands?.includes(brand) &&
      point.gasSaleFormats?.includes(format)
    ) {
      services.push({
        type: "gas_sale",
        label: "Achat de bouteille avec gaz",
        brand,
        format,
        price: point.gasSaleFee ?? null,
      })
    }

    if (services.length > 0) {
      alternatives.push({
        id: point.id,
        name: point.name,
        district: point.district,
        address: point.address,
        phone: point.phone,
        services,
        distanceKm: null,
        latitude: point.latitude ?? null,
        longitude: point.longitude ?? null,
        ratingAverage: point.ratingAverage ?? null,
        ratingCount: point.ratingCount ?? 0,
        badge: (point.badge ?? "none") as
          | "none"
          | "evalue"
          | "recommande"
          | "excellent",
      })
    }
  }

  return alternatives
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const brand = searchParams.get("brand")?.trim() || null
  const format = searchParams.get("format")?.trim() || null
  const zone = searchParams.get("zone")?.trim() || null
  const latParam = searchParams.get("lat")
  const lngParam = searchParams.get("lng")
  const userLat = latParam ? Number(latParam) : null
  const userLng = lngParam ? Number(lngParam) : null
  const hasGeolocation = userLat != null && userLng != null && !Number.isNaN(userLat) && !Number.isNaN(userLng)
  // Rayon de recherche initial en mètres (défaut 3 km), configurable par le client.
  const radiusParam = searchParams.get("radius")
  const radiusMeters = radiusParam ? Number.parseInt(radiusParam, 10) : null
  const effectiveRadius = radiusMeters ?? DEFAULT_RADIUS_METERS
  const bypassCache = searchParams.get("refresh") === "1"

  // Pagination params - pageSize plafonné à 10 résultats maximum par page.
  function parsePaginationParamPublic(value: string | null, fallback: number, max: number): number {
    const parsed = Number.parseInt(value ?? "", 10)
    if (!Number.isFinite(parsed) || parsed < 1) return fallback
    return Math.min(max, Math.max(1, parsed))
  }

  const page = parsePaginationParamPublic(searchParams.get("page"), 1, 100)
  const pageSize = parsePaginationParamPublic(searchParams.get("pageSize"), 10, 10)
  const offset = (page - 1) * pageSize

  const shouldRecordHistory = searchParams.get("history") === "1"

  // Enregistrer l'historique de recherche si demandé
  // ⚠️ Désactivé : plus de INSERT traffic_event à chaque recherche pour réduire
  // l'egress Neon. Le comptage des recherches se fait maintenant via le cache
  // serveur (serverCache) et les métriques dashboard, sans écrire en base à
  // chaque recherche. Pour réactiver, décommenter le bloc `await db.insert(...)`.
  const recordSearchHistory = async (resultsCount: number) => {
    if (!shouldRecordHistory) return
    // ancien code : await db.insert(trafficEvent).values({
    //   id: randomUUID(),
    //   eventType: "search",
    //   path: "/recherche-publique",
    //   userId: null,
    //   consented: false,
    //   metadata: {
    //     brand: brand?.slice(0, 100) ?? null,
    //     format: format?.slice(0, 50) ?? null,
    //     zone: zone?.slice(0, 200) ?? null,
    //     resultsCount,
    //   },
    // })
    // Note : le cache serveur (serverCache) assure le suivi des recherches.
  }

  // Build cache key from search criteria
  // Clé isolée de la recherche authentifiée (filtres isActive et TTL distincts).
  const cacheKey = cacheKeys.search({ scope: "public", brand, format, zone, lat: userLat, lng: userLng, page, pageSize, radius: effectiveRadius })

  // Try cache (short TTL for availability data) unless bypass requested
  if (!bypassCache) {
    const cached = serverCache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      // Still record history for analytics
      await recordSearchHistory(Number(cached.totalCount ?? 0))
      return NextResponse.json({ ...cached, cached: true })
    }
  }

  try {
    // Build conditions for pointDeVente query - only active points
    const pointConditions = [eq(pointDeVente.isActive, true)]
    if (zone) {
      const zoneCondition = or(
        ilike(pointDeVente.district, `%${zone}%`),
        ilike(pointDeVente.address, `%${zone}%`),
        ilike(pointDeVente.name, `%${zone}%`)
      )
      if (zoneCondition) pointConditions.push(zoneCondition as any)
    }

    // Récupère les vendeurs éligibles (abonnement/promo actif + compte non suspendu).
    // Si aucun vendeur n'est éligible, aucune disponibilité n'est affichée.
    const activeVendorIds = await getActiveVendorIds()

    const searchResult = await fetchPointsWithFallback(
      pointConditions,
      brand,
      format,
      zone,
      page,
      pageSize,
      offset,
      hasGeolocation,
      userLat,
      userLng,
      effectiveRadius,
      activeVendorIds
    )
    const { results, usedFallback, radiusUsed, beyondRadiusCount } = searchResult
    const { totalCount, totalPages } = searchResult

    // Les alternatives (points sans dispo mais avec services) sont déjà
    // incluses dans `results` par fetchPointsWithFallback. On les extrait
    // pour le champ séparé `alternatives` utilisé par le composant public.
    const alternatives: Alternative[] = results
      .filter((r) => !r.disponibiliteId)
      .map((r) => ({
        id: r.id,
        name: r.name,
        district: r.district,
        address: r.address,
        phone: r.phone,
        services: [
          r.hasExchange ? { type: "exchange" as const, label: "Échange de bouteille", brand: r.brand ?? "", format: r.format ?? "", price: null } : null,
          r.hasGasSale ? { type: "gas_sale" as const, label: "Vente de bouteille de gaz", brand: r.brand ?? "", format: r.format ?? "", price: null } : null,
        ].filter(Boolean) as AlternativeService[],
        distanceKm: r.distanceKm,
        latitude: r.latitude,
        longitude: r.longitude,
        ratingAverage: r.ratingAverage ?? null,
        ratingCount: r.ratingCount ?? 0,
        badge: r.badge ?? "none",
      }))

    // Calculer les distances pour les alternatives si géolocalisation disponible
    if (hasGeolocation && userLat != null && userLng != null) {
      for (const alt of alternatives) {
        if (alt.latitude != null && alt.longitude != null) {
          alt.distanceKm = calculateDistanceKm(
            userLat,
            userLng,
            alt.latitude,
            alt.longitude,
          )
        }
      }
      // Trier les alternatives par distance (plus proche en premier)
      alternatives.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))
    }

    await recordSearchHistory(results.length)

    const response = {
      results,
      count: results.length,
      totalCount,
      page,
      pageSize,
      totalPages,
      disponibiliteIds: results
        .filter((r) => r.disponibiliteId)
        .map((r) => r.disponibiliteId)
        .filter((id): id is string => Boolean(id)),
      usedFallback,
      alternatives,
      radiusUsed,
      beyondRadiusCount,
    }

    // Cache pour 5 secondes (TTL court pour la fraîcheur des disponibilités)
    // avec tags pour invalider après création/modification d'une disponibilité.
    if (!bypassCache) {
      serverCache.set(cacheKey, response, { ttlMs: SEARCH_CACHE_TTL_MS, tags: ['availabilities', 'search'] })
    }

    return NextResponse.json(response)
  } catch (err) {
    // Recherche indisponible (colonne manquante, timeout Neon, etc.) :
    // on retourne un résultat vide avec status 200 plutôt qu'une 500, pour
    // que le client affiche un état "aucune disponibilité" au lieu d'une
    // erreur bloquante.
    console.error("[GET /api/recherche-publique] search unavailable:", err)
    await recordSearchHistory(0)
    return NextResponse.json(
      {
        results: [],
        count: 0,
        totalCount: 0,
        page,
        pageSize,
        totalPages: 0,
        disponibiliteIds: [],
        alternatives: [],
        usedFallback: false,
        error: "La recherche est momentanément indisponible. Réessayez.",
      },
      { status: 200 }
    )
  }
}
