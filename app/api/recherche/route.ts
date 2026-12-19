import { NextRequest, NextResponse } from "next/server"
import { and, desc, ilike, inArray, or, eq, sql, count, isNotNull, isNull, gt } from "drizzle-orm"
import type { SQL } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { disponibilite, pointDeVente, trafficEvent, pointDeVenteTarif } from "@/db/schema"
import type { PointDeVenteBadge } from "@/db/schema"
import { effectiveStatus, isStale } from "@/lib/gaz"
import { gasBrandMatches } from "@/lib/gas-brands"
import { auth } from "@/lib/auth"
import {
  AD_ATTRIBUTION_COOKIE,
  recordConversionFromRequest,
} from "@/lib/publicite-attribution"
import { serverCache, cacheKeys } from "@/lib/server-cache"
import { RateLimiter } from "@/lib/rate-limit"

/** Rate limiter recherche : 30 requêtes par minute par IP. */
const searchRateLimiter = RateLimiter.ipOnly(30, 60_000)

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
  userLng: number | null
) {
  // 1. D'abord, récupérer les points actifs avec LIMIT (pagination côté SQL)
  const allPoints = (await db
    .select({
      id: pointDeVente.id,
      name: pointDeVente.name,
      district: pointDeVente.district,
      address: pointDeVente.address,
      phone: pointDeVente.phone,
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
      and(
        pointConditions.length > 0 ? and(...pointConditions) : undefined,
        eq(pointDeVente.isActive, true)
      )
    )
    .limit(pageSize)) as unknown as Array<{
    id: string
    name: string
    district: string | null
    address: string | null
    phone: string | null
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

  if (brand) {
    dispoConditions.push(ilike(disponibilite.brand, `%${brand}%`))
  }
  if (format) {
    dispoConditions.push(eq(disponibilite.format, format))
  }

  // Afficher toutes les disponibilités du point de vente (tous statuts),
  // seules les disponibilités expirées sont exclues.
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
        // Rating fields
        ratingAverage: point.ratingAverage ?? null,
        ratingCount: point.ratingCount ?? 0,
        badge: (point.badge ?? "none") as PointDeVenteBadge,
      }))
    }
  }

  // Trier par distance si géolocalisation
  const hasDistances = results.some((r) => r.distanceKm != null)
  if (hasGeolocation && hasDistances) {
    results.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))
  }

  // Pour la pagination : si on a utilisé le fallback, le totalCount = nombre de points fallback
  // Sinon, totalCount = nombre de dispo (pour la pagination standard)
  const effectiveTotalCount = usedFallback ? results.length : totalCount
  const effectiveTotalPages = Math.ceil(effectiveTotalCount / pageSize)

  return {
    points: allPoints,
    results,
    totalCount: effectiveTotalCount,
    totalPages: effectiveTotalPages,
    usedFallback,
  }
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
  ratingAverage: number | null
  ratingCount: number
  badge: "none" | "evalue" | "recommande" | "excellent"
}

/**
 * Quand aucune disponibilité classique n'est trouvée, cherche les points de
 * vente proposant un service compatible (échange / consigne / vente de
 * bouteille chargée) pour la marque ET le grammage recherchés.
 *
 * Les services ne sont retenus que s'ils sont activés ET configurés avec la
 * marque et le grammage exacts recherchés. Les tarifs proviennent de la table
 * `pointDeVenteTarif` (prix par marque/grammage/service) en priorité, avec
 * fallback sur les frais forfaitaires du point de vente. Aucun tarif n'est inventé.
 */
async function fetchAlternatives(
  pointConditions: SQL[],
  brand: string | null,
  format: string | null,
): Promise<Alternative[]> {
  if (!brand || !format) {
    return []
  }

  // 1. Récupérer les points de vente avec services compatibles (échange, consigne, vente gaz)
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
    .where(and(...pointConditions, serviceCondition))
    .limit(20)) as unknown as Array<{
    id: string
    name: string
    district: string | null
    address: string | null
    phone: string | null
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

  if (points.length === 0) {
    return []
  }

  // 2. Récupérer les tarifs détaillés depuis pointDeVenteTarif pour ces points
  const pointIds = points.map((p) => p.id)
  const tarifs = (await db
    .select({
      pointDeVenteId: pointDeVenteTarif.pointDeVenteId,
      serviceType: pointDeVenteTarif.serviceType,
      brand: pointDeVenteTarif.brand,
      format: pointDeVenteTarif.format,
      price: pointDeVenteTarif.price,
    })
    .from(pointDeVenteTarif)
    .where(
      and(
        inArray(pointDeVenteTarif.pointDeVenteId, pointIds),
        eq(pointDeVenteTarif.isActive, true),
        eq(pointDeVenteTarif.brand, brand),
        eq(pointDeVenteTarif.format, format),
      )
    )) as unknown as Array<{
    pointDeVenteId: string
    serviceType: "consigne" | "gas_sale"
    brand: string
    format: string
    price: number
  }>

  // 3. Construire un map pour accès rapide : pointId -> serviceType -> price
  const tarifMap = new Map<string, Map<string, number>>()
  for (const tarif of tarifs) {
    if (!tarifMap.has(tarif.pointDeVenteId)) {
      tarifMap.set(tarif.pointDeVenteId, new Map())
    }
    tarifMap.get(tarif.pointDeVenteId)!.set(tarif.serviceType, tarif.price)
  }

  // 4. Construire les alternatives avec tarifs précis
  const alternatives: Alternative[] = []

  for (const point of points) {
    const services: AlternativeService[] = []

    // Échange de bouteille (utilise exchangeFee forfaitaire - pas de tarif détaillé pour l'échange)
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

    // Consigne de bouteille (priorité au tarif détaillé pointDeVenteTarif)
    if (
      point.consigneEnabled &&
      point.consigneBrands?.includes(brand) &&
      point.consigneFormats?.includes(format)
    ) {
      const tarifPrice = tarifMap.get(point.id)?.get("consigne") ?? point.consigneFee ?? null
      services.push({
        type: "consigne",
        label: "Consigne de bouteille",
        brand,
        format,
        price: tarifPrice,
      })
    }

    // Achat de bouteille avec gaz (priorité au tarif détaillé pointDeVenteTarif)
    if (
      point.gasSaleEnabled &&
      point.gasSaleBrands?.includes(brand) &&
      point.gasSaleFormats?.includes(format)
    ) {
      const tarifPrice = tarifMap.get(point.id)?.get("gas_sale") ?? point.gasSaleFee ?? null
      services.push({
        type: "gas_sale",
        label: "Achat de bouteille avec gaz",
        brand,
        format,
        price: tarifPrice,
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

  const { searchParams } = new URL(request.url)
  const brand = searchParams.get("brand")?.trim() || null
  const format = searchParams.get("format")?.trim() || null
  const zone = searchParams.get("zone")?.trim() || null
  const latParam = searchParams.get("lat")
  const lngParam = searchParams.get("lng")
  const userLat = latParam ? Number(latParam) : null
  const userLng = lngParam ? Number(lngParam) : null
  const hasGeolocation = userLat != null && userLng != null && !Number.isNaN(userLat) && !Number.isNaN(userLng)

  // Pagination params - increased default pageSize to 50 for better UX
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10))
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("pageSize") ?? "50", 10)))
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
  const cacheKey = cacheKeys.search({ scope: "auth", brand, format, zone, lat: userLat, lng: userLng, page, pageSize })

  // Try cache (short TTL for availability data)
  const cached = serverCache.get<Record<string, unknown>>(cacheKey)
  if (cached) {
    // Still record history for analytics
    await recordSearchHistory(Number(cached?.totalCount ?? 0))
    return NextResponse.json({ ...cached, cached: true })
  }

  try {
    // Build conditions for pointDeVente query
    const pointConditions: SQL[] = []
    if (zone) {
      const zoneCondition = or(
        ilike(pointDeVente.district, `%${zone}%`),
        ilike(pointDeVente.address, `%${zone}%`),
        ilike(pointDeVente.name, `%${zone}%`)
      )
      if (zoneCondition) pointConditions.push(zoneCondition)
    }

    const { results, totalCount, totalPages, usedFallback } = await fetchPointsWithFallback(
      pointConditions,
      brand,
      format,
      zone,
      page,
      pageSize,
      offset,
      hasGeolocation,
      userLat,
      userLng
    )

    // Quand aucune disponibilité classique n'est trouvée avec des critères précis,
    // chercher des solutions de service (échange / consigne / vente bouteille chargée)
    // compatibles avec la marque + grammage recherchés.
    let alternatives: Alternative[] = []
    if ((results.length === 0 || usedFallback) && brand && format) {
      alternatives = await fetchAlternatives(pointConditions, brand, format)
    }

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
      { status: 200, headers: { "Cache-Control": "private, max-age=30" } }
    )
  }
}