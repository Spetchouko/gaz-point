import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, pointDeVente } from "@/db/schema"
import { eq, desc, and, inArray, count, sql } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import { formatDateTime } from "@/lib/gaz"
import { calculateDepotTotal, type ReservationServiceType } from "@/lib/reservation-amount"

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
    const status = searchParams.get("status")
    const pointId = searchParams.get("pointId")
    const page = parseInt(searchParams.get("page") ?? "1", 10) || 1
    const pageSize = parseInt(searchParams.get("pageSize") ?? "10", 10) || 10
    const section = searchParams.get("section") // "unverified" | "verified" | "all"

    // Get vendor's points
    const points = await db
      .select({ id: pointDeVente.id })
      .from(pointDeVente)
      .where(eq(pointDeVente.vendorId, user.id))

    const pointIds = points.map((p) => p.id)
    if (pointIds.length === 0) {
      return NextResponse.json({
        reservations: [],
        pagination: { total: 0, page, pageSize, totalPages: 0 },
      })
    }

    const conditions = [
      eq(reservation.vendorId, user.id),
      inArray(reservation.pointId, pointIds),
    ]

    // Filter by section
    if (section === "unverified") {
      conditions.push(inArray(reservation.status, ["pending", "en_attente"]))
    } else if (section === "verified") {
      conditions.push(sql`${reservation.status} NOT IN ('pending', 'en_attente')`)
    } else if (status) {
      conditions.push(eq(reservation.status, status))
    }

    if (pointId) {
      conditions.push(eq(reservation.pointId, pointId))
    }

    const totalResult = await db
      .select({ count: count() })
      .from(reservation)
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .where(and(...conditions))
      .catch(() => [{ count: 0 }])

    const total = totalResult[0]?.count ?? 0

    const reservations = await db
      .select({
        id: reservation.id,
        clientName: reservation.clientName,
        clientPhone: reservation.clientPhone,
        vendorId: reservation.vendorId,
        pointId: reservation.pointId,
        brand: reservation.brand,
        format: reservation.format,
        quantity: reservation.quantity,
        reservationCode: reservation.reservationCode,
        amount: reservation.amount,
        amountType: reservation.amountType,
        status: reservation.status,
        reservedAt: reservation.reservedAt,
        collectedAt: reservation.collectedAt,
        cancelledAt: reservation.cancelledAt,
        expiresAt: reservation.expiresAt,
        depotAmount: reservation.depotAmount,
        pointName: pointDeVente.name,
        pointDistrict: pointDeVente.district,
        pointAddress: pointDeVente.address,
        dispoPrice: reservation.reservationFee,
        pointDeliveryFee: pointDeVente.deliveryFee,
        pointExchangeFee: pointDeVente.exchangeFee,
        pointGasSaleFee: pointDeVente.gasSaleFee,
        reservationFee: reservation.reservationFee,
        deliveryFee: reservation.deliveryFee,
        gasPrice: reservation.gasPrice,
        exchangeFee: reservation.exchangeFee,
        gasSaleFee: reservation.gasSaleFee,
        deliveryMode: reservation.deliveryMode,
        cancellationDeadline: reservation.cancellationDeadline,
      })
      .from(reservation)
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .where(and(...conditions))
      .limit(Math.max(pageSize, 1))
      .offset((page - 1) * pageSize)
      .orderBy(desc(reservation.reservedAt))

    const now = new Date()
    const reservationsWithStatus = reservations.map((r) => {
      const isExpired = r.expiresAt && new Date(r.expiresAt) < now
      let effectiveStatus = r.status
      let statusLabel = r.status
      switch (r.status) {
        case "confirmed":
          effectiveStatus = "confirmed"
          statusLabel = "Confirmée"
          break
        case "collected":
          effectiveStatus = "collected"
          statusLabel = "Récupérée"
          break
        case "cancelled":
          effectiveStatus = "cancelled"
          statusLabel = "Annulée"
          break
        case "en_attente":
        case "pending":
          effectiveStatus = "en_attente"
          statusLabel = "En attente"
          break
        case "terminee":
        case "completed":
          effectiveStatus = "terminee"
          statusLabel = "Terminée"
          break
        default:
          effectiveStatus = r.status
          statusLabel = r.status
      }

      const serviceType: ReservationServiceType =
        r.amountType === "consigne" && (r.pointGasSaleFee ?? 0) > 0
          ? "gasSale"
          : (r.pointExchangeFee ?? 0) > 0
          ? "exchange"
          : "recharge"

      const depotAmount = r.depotAmount ?? calculateDepotTotal({
        serviceType,
        gasPrice: r.dispoPrice,
        quantity: r.quantity,
        exchangeFee: r.pointExchangeFee ?? null,
        gasSaleFee: r.pointGasSaleFee ?? null,
        deliveryFee: r.pointDeliveryFee ?? null,
      })

      return {
        ...r,
        status: effectiveStatus,
        statusLabel,
        isExpired,
        qrCode: undefined,
        depotAmount,
        reservedAtFormatted: formatDateTime(r.reservedAt),
        collectedAtFormatted: r.collectedAt ? formatDateTime(r.collectedAt) : null,
        cancelledAtFormatted: r.cancelledAt ? formatDateTime(r.cancelledAt) : null,
      }
    })

    return NextResponse.json({
      reservations: reservationsWithStatus,
      pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    })
  } catch (err) {
    console.error("[reservation/vendor-paginated] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des réservations" },
      { status: 500 }
    )
  }
}