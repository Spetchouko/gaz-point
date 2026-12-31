import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, pointDeVente, disponibilite } from "@/db/schema"
import { eq, desc, and, count, lt, ilike, gte, isNull } from "drizzle-orm"
import { getCurrentUser } from "@/lib/session"
import { formatDateTime } from "@/lib/gaz"
import { serverCache, cacheKeys, cacheTags } from "@/lib/server-cache"

// Version du cache pour invalider les données en cas de changement de schéma
const CACHE_VERSION = "v2"

function buildReservationWhere(userId: string, params: URLSearchParams) {
  const conditions = [eq(reservation.userId, userId)]

  // Status filter
  const status = params.get("status")
  const now = new Date()
  if (status === "expired") {
    conditions.push(
      and(
        eq(reservation.status, "confirmed"),
        lt(reservation.expiresAt, now)
      )!
    )
  } else if (status && status !== "all") {
    conditions.push(eq(reservation.status, status))
  }

  // Date filter
  const dateFilter = params.get("dateFilter")
  if (dateFilter && dateFilter !== "all") {
    let startDate: Date | null = null
    switch (dateFilter) {
      case "today":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        break
      case "week":
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        break
      case "month":
        startDate = new Date(now.getFullYear(), now.getMonth(), 1)
        break
      case "year":
        startDate = new Date(now.getFullYear(), 0, 1)
        break
      default:
        startDate = null
    }
    if (startDate) {
      conditions.push(gte(reservation.reservedAt, startDate))
    }
  }

  // Search query filter
  const searchQuery = params.get("searchQuery")?.trim()
  if (searchQuery) {
    conditions.push(
      ilike(reservation.reservationCode, `%${searchQuery}%`)
    )
  }

  // Specific reservation ID
  const reservationId = params.get("reservation")
  if (reservationId) {
    conditions.push(eq(reservation.id, reservationId))
  }

  return and(...conditions)
}

export async function GET(req: NextRequest) {
  const startTime = Date.now()
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { searchParams } = new URL(req.url)
    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") ?? "1", 10) || 1
    )
    const pageSize = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(searchParams.get("pageSize") ?? "50", 10) || 50
      )
    )

    // Build where clause with all filters
    const where = buildReservationWhere(currentUser.id, searchParams)

// Cache key per user + filters + version (invalidate on schema change)
    const cacheKey = `${CACHE_VERSION}:${cacheKeys.userReservations(currentUser.id, page, pageSize, searchParams.toString())}`

    // Try cache (short TTL for user data freshness)
    let cached: Record<string, unknown> | null = null
    try {
      cached = serverCache.get<Record<string, unknown>>(cacheKey)
    } catch {
      // Cache non critique : on ignore l'erreur et on requête la DB
    }
    if (cached) {
      return NextResponse.json({ ...cached, cached: true })
    }

    // Déterminer si l'utilisateur est un client
    const isClient = currentUser.role === "client"

    // Combiner la condition de base avec le filtre de masquage client
    // Si l'utilisateur est un client, on ajoute la condition clientHiddenAt IS NULL
    const clientHiddenCondition = isClient
      ? and(isNull(reservation.clientHiddenAt))
      : undefined

    const baseWhere = clientHiddenCondition
      ? and(where, clientHiddenCondition)
      : where

    const conditions = [baseWhere]

    const now = new Date()

    let totalResult: Array<{ count: number }>
    try {
      totalResult = await db
        .select({ count: count() })
        .from(reservation)
        .where(conditions.length > 1 ? and(...conditions)! : conditions[0]!)
    } catch (dbError) {
      console.error("[reservation/my] DB count error:", dbError)
      return NextResponse.json(
        { error: "Erreur lors de la récupération des réservations" },
        { status: 500 }
      )
    }

    const total = totalResult[0]?.count ?? 0

    interface ReservationRow {
  id: string
  clientName: string
  clientPhone: string | null
  vendorId: string | null
  pointId: string | null
  disponibiliteId: string | null
  brand: string | null
  format: string | null
  quantity: number | null
  reservationCode: string
  amount: number | null
  depotAmount: number | null
  reservationFee: number | null
  deliveryFee: number | null
  gasPrice: number | null
  exchangeFee: number | null
  gasSaleFee: number | null
  deliveryMode: string | null
  cancellationDeadline: Date | null
  amountType: string | null
  status: string | null
  reservedAt: Date | null
  collectedAt: Date | null
  cancelledAt: Date | null
  expiresAt: Date | null
  pointName: string | null
  pointDistrict: string | null
  pointAddress: string | null
  pointPhone: string | null
  dispoPrice: number | null
  pointDeliveryFee: number | null
  pointExchangeFee: number | null
  pointGasSaleFee: number | null
  [key: string]: unknown
}

let reservations: ReservationRow[] = []
    try {
      reservations = await db
        .select({
          id: reservation.id,
          clientName: reservation.clientName,
          clientPhone: reservation.clientPhone,
          vendorId: reservation.vendorId,
          pointId: reservation.pointId,
          disponibiliteId: reservation.disponibiliteId,
          brand: reservation.brand,
          format: reservation.format,
          quantity: reservation.quantity,
          reservationCode: reservation.reservationCode,
          amount: reservation.amount,
          depotAmount: reservation.depotAmount,
          reservationFee: reservation.reservationFee,
          deliveryFee: reservation.deliveryFee,
          gasPrice: reservation.gasPrice,
          exchangeFee: reservation.exchangeFee,
          gasSaleFee: reservation.gasSaleFee,
          deliveryMode: reservation.deliveryMode,
          cancellationDeadline: reservation.cancellationDeadline,
          amountType: reservation.amountType,
          status: reservation.status,
          reservedAt: reservation.reservedAt,
          collectedAt: reservation.collectedAt,
          cancelledAt: reservation.cancelledAt,
          expiresAt: reservation.expiresAt,
          pointName: pointDeVente.name,
          pointDistrict: pointDeVente.district,
          pointAddress: pointDeVente.address,
          pointPhone: pointDeVente.phone,
          dispoPrice: disponibilite.price,
          pointDeliveryFee: pointDeVente.deliveryFee,
          pointExchangeFee: pointDeVente.exchangeFee,
          pointGasSaleFee: pointDeVente.gasSaleFee,
        })
        .from(reservation)
        .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
        .leftJoin(disponibilite, eq(reservation.disponibiliteId, disponibilite.id))
        .where(conditions.length > 1 ? and(...conditions)! : conditions[0]!)
        .limit(Math.max(pageSize, 1))
        .offset((page - 1) * pageSize)
        .orderBy(desc(reservation.reservedAt))
    } catch (dbError) {
      console.error("[reservation/my] DB select error:", dbError)
      return NextResponse.json(
        { error: "Erreur lors de la récupération des réservations" },
        { status: 500 }
      )
    }

    // Construire la liste sans génération de QR code (trop lent en serverless,
    // le QR code n'est nécessaire que dans le détail de réservation)
    const reservationsWithStatus = reservations.map((r) => {
      try {
        const isExpired = r.expiresAt && new Date(r.expiresAt) < now
        const effectiveStatus = isExpired && r.status === "confirmed" ? "expired" : r.status

        // Utiliser le montant total stocké en base (pas de recalcul)
        const depotAmount = r.depotAmount ?? null

        return {
          ...r,
          status: effectiveStatus,
          isExpired,
          qrCode: null, // QR code généré à la demande dans le détail
          depotAmount,
          reservationFee: r.reservationFee ?? null,
          deliveryFee: r.deliveryFee ?? null,
          gasPrice: r.gasPrice ?? null,
          exchangeFee: r.exchangeFee ?? null,
          gasSaleFee: r.gasSaleFee ?? null,
          deliveryMode: r.deliveryMode ?? null,
          cancellationDeadline: r.cancellationDeadline,
          reservedAtFormatted: r.reservedAt ? formatDateTime(r.reservedAt) : null,
          collectedAtFormatted: r.collectedAt ? formatDateTime(r.collectedAt) : null,
          cancelledAtFormatted: r.cancelledAt ? formatDateTime(r.cancelledAt) : null,
        }
      } catch (reservationError) {
        // Une réservation individuelle ne doit pas faire échouer toute la liste
        console.error("[reservation/my] erreur sur réservation", r.id, reservationError)
        return {
          ...r,
          status: r.status,
          isExpired: false,
          qrCode: null,
          depotAmount: r.depotAmount ?? null,
          reservationFee: r.reservationFee ?? null,
          deliveryFee: r.deliveryFee ?? null,
          gasPrice: r.gasPrice ?? null,
          exchangeFee: r.exchangeFee ?? null,
          gasSaleFee: r.gasSaleFee ?? null,
          deliveryMode: r.deliveryMode ?? null,
          cancellationDeadline: r.cancellationDeadline,
          reservedAtFormatted: r.reservedAt ? formatDateTime(r.reservedAt) : null,
          collectedAtFormatted: r.collectedAt ? formatDateTime(r.collectedAt) : null,
          cancelledAtFormatted: r.cancelledAt ? formatDateTime(r.cancelledAt) : null,
        }
      }
    })

    const response = {
      reservations: reservationsWithStatus,
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
      // Durée de la requête pour monitoring
      _durationMs: Date.now() - startTime,
    }

    // Cache for 15 seconds (short TTL for user data freshness)
    try {
      // Le tag est indispensable : invalidateOnReservationChange() parcourt
      // les tags, sans lui cette réponse resterait périmée jusqu'au TTL.
      serverCache.set(cacheKey, response, { ttlMs: 15_000, tags: [cacheTags.reservations] })
    } catch {
      // Cache non critique : on ignore l'erreur
    }

    return NextResponse.json(response)
  } catch (err) {
    console.error("[reservation/my] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des réservations" },
      { status: 500 }
    )
  }
}
