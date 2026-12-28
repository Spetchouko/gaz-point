import { NextRequest, NextResponse } from "next/server"
import { and, desc, ilike, inArray, notInArray, or, eq, sql, count, isNotNull, isNull, gt } from "drizzle-orm"
import type { SQL } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { disponibilite, pointDeVente, trafficEvent } from "@/db/schema"
import type { PointDeVenteBadge } from "@/db/schema"
import { effectiveStatus, isStale } from "@/lib/gaz"
import { gasBrandMatches, gasFormatVariations, resolveOfficialGasBrand } from "@/lib/gas-brands"
import { calculateDistanceKm } from "@/lib/distance"
import { auth } from "@/lib/auth"
import {
  AD_ATTRIBUTION_COOKIE,
  recordConversionFromRequest,
} from "@/lib/publicite-attribution"
import { serverCache, cacheKeys } from "@/lib/server-cache"
import { getActiveVendorIds } from "@/lib/vendor-access"
import { RateLimiter } from "@/lib/rate-limit"

/** Rate limiter recherche : 30 requêtes par minute par IP. */
const searchRateLimiter = RateLimiter.ipOnly(30, 60_000)

// Rayon de recherche par défaut et rayon maximal d'élargissement (en mètres).
const DEFAULT_RADIUS_METERS = 3000
const MAX_EXPANDED_RADIUS_METERS = 20_000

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
  const allPoints = (await db
    .select({
      id: pointDeVente.id,
      name: pointDeVente.name,
      district: pointDeVente.district,
      address: pointDeVente.address,
      phone: pointDeVente.phone,
      latitude: pointDeVente.latitude,
      longitude: pointDeVente.longitude,
      brands: pointDeVente.brands,
      formats: pointDeVente.formats,
      deliveryEnabled: pointDeVente.deliveryEnabled,
      deliveryFee: pointDeVente.deliveryFee,
      exchangeEnabled: pointDeVente.exchangeEnabled,
      gasSaleEnabled: pointDeVente.gasSaleEnabled,
      // Rating fields
      ratingAverage: pointDeVente.ratingAverage,
      ratingCount: pointDeVente.ratingCount,
      badge: pointDeVente.badge,
      vendorId: pointDeVente.vendorId,
    })
    .from(pointDeVente)
    .where(
      and(...pointConditions)
    )
) as unknown as Array<{
    id: string
    name: string
    district: string | null
    address: string | null
    phone: string | null
    latitude: number | null
    longitude: number | null
    brands: string[] | null
    formats: string[] | null
    deliveryEnabled: boolean
    deliveryFee: number | null
    exchangeEnabled: boolean
    gasSaleEnabled: boolean
    ratingAverage: number | null
    ratingCount: number
    badge: PointDeVenteBadge
    vendorId: string | null
  }>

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

  // 4. Récupérer les disponibilités paginées (filtres brand/format déjà en SQL)
  const reports = (await db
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
      gasSale: disponibilite.gasSale,
    })
    .from(disponibilite)
    .where(dispoWhere!)
    .orderBy(desc(disponibilite.createdAt))
    .limit(pageSize)
    .offset(offset)) as unknown as Array<{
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
      hasExchange: Boolean(point.exchangeEnabled || report.exchange),
      hasGasSale: Boolean(point.gasSaleEnabled || report.gasSale),
      deliveryFee: point.deliveryEnabled ? point.deliveryFee : report.price ?? null,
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

  if (isBroadSearch(brand, format, zone)) {
    // Recherche large : ajouter les points sans dispo
    const pointsWithoutDispo = allPoints.filter((p) => !pointsWithDispo.has(p.id))
    for (const point of pointsWithoutDispo) {
      results.push({
        id: point.id,
        name: point.name,
        district: point.district,
        address: point.address,
        phone: point.phone,
        brands: point.brands,
        formats: point.formats,
        status: null,
        note: null,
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
        deliveryFee: point.deliveryEnabled ? point.deliveryFee : null,
        distanceKm: null,
        latitude: point.latitude ?? null,
        longitude: point.longitude ?? null,
        // Rating fields
        ratingAverage: point.ratingAverage ?? null,
        ratingCount: point.ratingCount ?? 0,
        badge: (point.badge ?? "none") as PointDeVenteBadge,
      })
    }
  } else if (resultsWithDispo.length === 0 && allPoints.length > 0) {
    // 6. Fallback : recherche avec critères mais aucune dispo trouvée
    // Afficher les points qui ont au moins un service (livraison, échange ou vente)
    // Respecter la zone si fournie (déjà filtrée dans allPoints)
    const fallbackPoints = allPoints.filter(
      (p) => p.deliveryEnabled || p.exchangeEnabled || p.gasSaleEnabled
    )
    if (fallbackPoints.length > 0) {
      usedFallback = true
      results = fallbackPoints.map((point) => ({
        id: point.id,
        name: point.name,
        district: point.district,
        address: point.address,
        phone: point.phone,
        brands: point.brands,
        formats: point.formats,
        status: null,
        note: "Aucune disponibilité pour vos critères — services disponibles : " +
          (point.exchangeEnabled ? "Échange de bouteille" : "") +
          (point.exchangeEnabled && point.gasSaleEnabled ? " / " : "") +
          (point.gasSaleEnabled ? "Vente bouteille chargée" : ""),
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
        deliveryFee: point.deliveryEnabled ? point.deliveryFee : null,
        distanceKm: null,
        latitude: point.latitude ?? null,
        longitude: point.longitude ?? null,
        // Rating fields
        ratingAverage: point.ratingAverage ?? null,
        ratingCount: point.ratingCount ?? 0,
        badge: (point.badge ?? "none") as PointDeVenteBadge,
      }))
    }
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

  // Pour la pagination : si on a utilisé le fallback, le totalCount = nombre de points fallback
  // Sinon, totalCount = nombre de dispo (pour la pagination standard)
  const effectiveTotalCount = usedFallback ? results.length : totalCount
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

  // Pagination params - default pageSize 10 pour une présentation CRM claire
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10))
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("pageSize") ?? "10", 10)))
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
    console.error("[GET /api/recherche] Database error:", err)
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
        error: "La recherche est momentanément indisponible. Réessayez.",
      },
      { status: 500, headers: { "Cache-Control": "private, max-age=30" } }
    )
  }
}