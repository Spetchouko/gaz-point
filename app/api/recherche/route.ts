import { NextRequest, NextResponse } from "next/server"
import { and, desc, ilike, inArray, notInArray, or, eq, sql, count, isNotNull, isNull, gt } from "drizzle-orm"
import type { SQL } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { disponibilite, pointDeVente, trafficEvent } from "@/db/schema"
import type { PointDeVenteBadge } from "@/db/schema"
import { effectiveStatus, isStale } from "@/lib/gaz"
import { gasBrandMatches, gasFormatVariations, normalizeGasFormat, resolveOfficialGasBrand } from "@/lib/gas-brands"
import { calculateDistanceKm } from "@/lib/distance"
import { auth } from "@/lib/auth"
import {
  AD_ATTRIBUTION_COOKIE,
  recordConversionFromRequest,
} from "@/lib/publicite-attribution"
import { serverCache, cacheKeys } from "@/lib/server-cache"
import { getActiveVendorIds } from "@/lib/vendor-access"
import { serviceMatchesCriteria } from "@/lib/search-service-matching"
import { withTransientRetry } from "@/lib/transient-retry"
import { RateLimiter } from "@/lib/rate-limit"

/** Rate limiter recherche : 30 requêtes par minute par IP. */
const searchRateLimiter = RateLimiter.ipOnly(30, 60_000)

// Rayon de recherche par défaut et rayon maximal d'élargissement (en mètres).
const DEFAULT_RADIUS_METERS = 3000
const MAX_EXPANDED_RADIUS_METERS = 20_000

// Nombre maximal de points de vente chargés en mémoire pour une recherche.
// Empêche le scan O(N) de tous les points actifs (C-01) et limite la clause IN.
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
  vendorId: string | null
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
 * Détermine si la recherche est "large" (aucun critère de filtre marque/format/zone)
 * Dans ce cas, on veut afficher tous les points actifs même sans disponibilité.
 */
function isBroadSearch(brand: string | null, format: string | null, zone: string | null): boolean {
  return !brand && !format && !zone
}

/**
 * Récupère les points de vente avec fallback sur les services (échange/vente)
 * quand aucune disponibilité n'est trouvée.
 * NOTE: LIMIT appliqué pour éviter de charger tous les points en mémoire (C-01 fix).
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
  // "column does not exist" sur les colonnes non migrées de Neon
  // (consigneEnabled, latitude, longitude, etc.). normalizeDepotRow filtre
  // automatiquement les colonnes absentes.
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
    // consigneEnabled n'est pas garantie d'exister sur toutes les bases Neon :
    // valeur par défaut false (service non présenté si colonne absente).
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

  // Ne montrer que les disponibilités actives et non expirées
  dispoConditions.push(eq(disponibilite.status, "disponible"))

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

  // Exclure les disponibilités expirées
  const notExpired = or(
    isNull(disponibilite.expiresAt),
    gt(disponibilite.expiresAt, new Date())
  )
  if (notExpired) dispoConditions.push(notExpired)

  // 3. Compter le total de disponibilités pour la pagination
  const dispoWhere = and(...dispoConditions)
  const totalCountResult = await db
    .select({ count: count() })
    .from(disponibilite)
    .where(dispoWhere!)
  const totalCount = Number(totalCountResult[0]?.count ?? 0)

  // 4. Récupérer les disponibilités
  // - Recherche large (aucun critère) : on charge toutes les disponibilités
  //   des points retenus, puis on pagine en mémoire le jeu combiné
  //   (points avec dispo + points sans dispo).
  // - Recherche filtrée : pagination SQL directe par LIMIT/OFFSET.
  const isBroad = isBroadSearch(brand, format, zone)
  // `any` évite un problème de typage Drizzle sur le chaînage conditionnel
  // de .limit()/.offset() (reassignment change le type du builder).
  let reportsQuery: any = db
    .select({
      id: disponibilite.id,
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
    .where(dispoWhere!)
    .orderBy(desc(disponibilite.createdAt))
  if (!isBroad) {
    reportsQuery = reportsQuery.limit(pageSize).offset(offset)
  }
  const reports = (await reportsQuery) as unknown as Array<{
    id: string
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
      vendorId: point.vendorId ?? null,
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
      badge: point.badge ?? "none",
    })
  }

  // 5. Si recherche large (aucun critère) ET qu'on a des points sans dispo,
  // les ajouter au résultat (sans info de dispo spécifique)
  let results: SearchResult[] = [...resultsWithDispo]
  let usedFallback = false
  let fallbackTotal = 0
  let broadTotal = 0

  /**
   * Transforme un point de vente (sans disponibilité spécifique) en résultat de
   * recherche, utilisé pour la recherche large et le fallback services.
   */
  function pointToSearchResult(point: (typeof allPoints)[number], note: string | null): SearchResult {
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
      vendorId: point.vendorId ?? null,
      hasDelivery: Boolean(point.deliveryEnabled),
      hasExchange: Boolean(point.exchangeEnabled),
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
    return pointToSearchResult(
      p,
      services.length > 0 ? "Services disponibles : " + services.join(" / ") : null
    )
  })

  const combinedResults = [...resultsWithDispo, ...pointsWithoutDispoResults]
  const combinedTotal = combinedResults.length

  if (isBroad) {
    // Recherche large : pagination en mémoire du jeu combiné.
    broadTotal = combinedTotal
    results = combinedResults.slice(offset, offset + pageSize)
  } else {
    // Recherche filtrée : les points avec dispo sont déjà paginés en SQL.
    // Les points sans dispo mais avec services sont ajoutés après.
    // Pour éviter les doublons et garantir la cohérence, on pagine le jeu
    // combiné en mémoire.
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
  let radiusUsed = radiusMeters ?? DEFAULT_RADIUS_METERS
  let beyondRadiusCount = 0
  if (hasGeolocation && radiusMeters != null) {
    const radiusKm = (radiusMeters ?? DEFAULT_RADIUS_METERS) / 1000
    const withinRadius = results.filter(
      (r) => r.distanceKm == null || r.distanceKm <= radiusKm,
    )
    beyondRadiusCount = results.length - withinRadius.length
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
  // - recherche large : total = combiné (dispo + points sans dispo), déjà paginé en mémoire
  // - fallback : total = nombre de points fallback (déjà paginé en mémoire)
  // - sinon : total = nombre de dispo (pagination SQL)
  const effectiveTotalCount = isBroad
    ? broadTotal
    : usedFallback
      ? fallbackTotal
      : totalCount
  const effectiveTotalPages = Math.ceil(effectiveTotalCount / pageSize)

  // Construire la liste des alternatives (points sans dispo mais avec services)
  const alternatives = usedFallback
    ? results.filter((r) => !r.disponibiliteId)
    : []

  return {
    points: allPoints,
    results,
    alternatives,
    totalCount: effectiveTotalCount,
    totalPages: effectiveTotalPages,
    usedFallback,
    radiusUsed,
    beyondRadiusCount,
  }
}

export async function GET(request: NextRequest) {
  // Rate limiting : 30 requêtes par minute par IP (protège contre les appels abusifs)
  const rateCheck = searchRateLimiter.checkRateLimit(request)
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: "Trop de requêtes. Veuillez patienter avant de réessayer." },
      { status: 429 }
    )
  }

  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user) {
    return NextResponse.json({ error: "Authentification requise" }, { status: 401 })
  }

  // Exclure les propres points de vente du vendeur connecté.
  // L'identité est résolue côté serveur à partir de la session authentifiée,
  // jamais à partir d'un identifiant transmis par le navigateur.
  let vendorPointIds: string[] = []
  if (session.user.role === "vendor") {
    const vendorPoints = await db
      .select({ id: pointDeVente.id })
      .from(pointDeVente)
      .where(eq(pointDeVente.vendorId, session.user.id))
    vendorPointIds = vendorPoints.map((p) => p.id)
  }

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

  // Pagination params - pageSize plafonné à 10 résultats maximum par page.
  function parsePaginationParam(value: string | null, fallback: number, max: number): number {
    const parsed = Number.parseInt(value ?? "", 10)
    if (!Number.isFinite(parsed) || parsed < 1) return fallback
    return Math.min(max, Math.max(1, parsed))
  }

  const page = parsePaginationParam(searchParams.get("page"), 1, 100)
  const pageSize = parsePaginationParam(searchParams.get("pageSize"), 10, 10)
  const offset = (page - 1) * pageSize

  // Enregistrer TOUTES les recherches (y compris sans filtres) dans l'historique
  // ⚠️ Désactivé : plus de INSERT traffic_event à chaque requête pour réduire
  // l'egress Neon. Le comptage des recherches se fait maintenant via le cache
  // serveur (serverCache) et les métriques dashboard, sans écrire en base à
  // chaque recherche. Pour réactiver, décommenter le bloc `await db.insert(...)`.
  const recordSearchHistory = async (resultsCount: number) => {
    // ancien code : await db.insert(trafficEvent).values({
    //   id: randomUUID(),
    //   eventType: "search",
    //   path: "/dashboard/recherches",
    //   userId: session?.user?.id,
    //   consented: false,
    //   metadata: {
    //     brand: brand?.slice(0, 100) ?? null,
    //     format: format?.slice(0, 50) ?? null,
    //     zone: zone?.slice(0, 200) ?? null,
    //     resultsCount,
    //     isGeneralSearch: !brand && !format && !zone,
    //   },
    // })
    // Note : le cache serveur (serverCache) assure le suivi des recherches.
  }

  // Build cache key from search criteria
  // Le contexte fait partie de la clé : la recherche authentifiée et la
  // recherche publique n'ont pas les mêmes filtres ni le même TTL.
  // L'identité vendeur est incluse pour isoler le cache : les résultats
  // excluent les propres points du vendeur, ils ne doivent donc pas être
  // partagés entre vendeurs.
  const cacheKey = cacheKeys.search({
    scope: "auth",
    brand,
    format,
    zone,
    lat: userLat,
    lng: userLng,
    page,
    pageSize,
    radius: effectiveRadius,
    vendorId: session.user.role === "vendor" ? session.user.id : undefined,
  })

  // Try cache (short TTL for availability data)
  const cached = serverCache.get<Record<string, unknown>>(cacheKey)
  if (cached) {
    // Still record history for analytics
    await recordSearchHistory(Number(cached?.totalCount ?? 0))
    return NextResponse.json({ ...cached, cached: true })
  }

  try {
    // Build conditions for pointDeVente query
    const pointConditions: SQL[] = [eq(pointDeVente.isActive, true)]
    if (zone) {
      const zoneCondition = or(
        ilike(pointDeVente.district, `%${zone}%`),
        ilike(pointDeVente.address, `%${zone}%`),
        ilike(pointDeVente.name, `%${zone}%`)
      )
      if (zoneCondition) pointConditions.push(zoneCondition)
    }

    // Exclure les propres points de vente du vendeur connecté (côté serveur).
    if (vendorPointIds.length > 0) {
      pointConditions.push(notInArray(pointDeVente.id, vendorPointIds))
    }

    // Récupère les vendeurs éligibles (abonnement/promo actif + compte non suspendu).
    // Si aucun vendeur n'est éligible, aucune disponibilité n'est affichée.
    const activeVendorIds = await getActiveVendorIds()

    const {
      results,
      alternatives,
      totalCount,
      totalPages,
      usedFallback,
      radiusUsed,
      beyondRadiusCount,
    } = await fetchPointsWithFallback(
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

    if (request.cookies.get(AD_ATTRIBUTION_COOKIE)) {
      await recordConversionFromRequest(request, "search", { userId: session?.user?.id })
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

    // Cache for 30 seconds (short TTL for availability freshness) with tags for invalidation
    serverCache.set(cacheKey, response, { ttlMs: 30_000, tags: ['availabilities', 'search'] })

    return NextResponse.json(response, {
      headers: { "Cache-Control": "private, max-age=30" },
    })
  } catch (err) {
    // Recherche indisponible (colonne manquante, timeout Neon, etc.) :
    // on retourne un résultat vide avec status 200 plutôt qu'une 500, pour
    // que le client affiche un état "aucune disponibilité" au lieu d'une
    // erreur bloquante. Le journal conserve la trace pour diagnostic.
    console.error("[GET /api/recherche] search unavailable:", err)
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
      { status: 200, headers: { "Cache-Control": "private, max-age=30" } }
    )
  }
}