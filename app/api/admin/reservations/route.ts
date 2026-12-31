import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, user, pointDeVente, disponibilite } from "@/db/schema"
import { eq, count, desc, ilike, or, and } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { calculateDepotTotal, type ReservationServiceType } from "@/lib/reservation-amount"

export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("reservations")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const page = parseInt(searchParams.get("page") ?? "1", 10) || 1
    const pageSize = parseInt(searchParams.get("pageSize") ?? "20", 10) || 20
    const search = searchParams.get("search") ?? ""
    const status = searchParams.get("status") ?? ""

    const conditions = []

    if (search) {
      conditions.push(
        or(
          ilike(reservation.reservationCode, `%${search}%`),
          ilike(reservation.clientName, `%${search}%`),
          ilike(pointDeVente.name, `%${search}%`)
        )
      )
    }
    if (status) {
      conditions.push(eq(reservation.status, status))
    }

    const [totalResult] = await db
      .select({ count: count() })
      .from(reservation)
      .leftJoin(user, eq(reservation.userId, user.id))
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .catch(() => [{ count: 0 }])

    const total = totalResult.count ?? 0

    const reservations = await db
      .select({
        id: reservation.id,
        reservationCode: reservation.reservationCode,
        status: reservation.status,
        brand: reservation.brand,
        format: reservation.format,
        quantity: reservation.quantity,
        amount: reservation.amount,
        amountType: reservation.amountType,
        isVerified: reservation.isVerified,
        reservedAt: reservation.reservedAt,
        collectedAt: reservation.collectedAt,
        cancelledAt: reservation.cancelledAt,
        expiresAt: reservation.expiresAt,
        clientName: reservation.clientName,
        clientPhone: reservation.clientPhone,
        clientUserName: user.name,
        clientUserEmail: user.email,
        vendorId: reservation.vendorId,
        pointId: reservation.pointId,
        pointName: pointDeVente.name,
        pointDistrict: pointDeVente.district,
        // Pour depotAmount
        dispoPrice: disponibilite.price,
        pointDeliveryFee: pointDeVente.deliveryFee,
        pointExchangeFee: pointDeVente.exchangeFee,
        pointGasSaleFee: pointDeVente.gasSaleFee,
        // Champs financiers stockés
        reservationFee: reservation.reservationFee,
        deliveryFee: reservation.deliveryFee,
        gasPrice: reservation.gasPrice,
        exchangeFee: reservation.exchangeFee,
        gasSaleFee: reservation.gasSaleFee,
        deliveryMode: reservation.deliveryMode,
      })
      .from(reservation)
      .leftJoin(user, eq(reservation.userId, user.id))
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .leftJoin(disponibilite, eq(reservation.disponibiliteId, disponibilite.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(reservation.reservedAt))
      .limit(Math.max(pageSize, 1))
      .offset((page - 1) * pageSize)

    // Calculer depotAmount pour chaque réservation
    const reservationsWithDepotAmount = reservations.map((r) => {
      // Pour les réservations existantes, on détermine le serviceType depuis amountType :
      // - "consigne" avec gasSaleFee > 0 → gasSale (bouteille complète)
      // - exchangeFee > 0 → exchange
      // - défaut → recharge
      const serviceType: ReservationServiceType =
        r.amountType === "consigne" && (r.pointGasSaleFee ?? 0) > 0
          ? "gasSale"
          : (r.pointExchangeFee ?? 0) > 0
          ? "exchange"
          : "recharge"

      return {
        ...r,
        depotAmount: calculateDepotTotal({
          serviceType,
          gasPrice: r.dispoPrice,
          quantity: r.quantity,
          exchangeFee: r.pointExchangeFee ?? null,
          gasSaleFee: r.pointGasSaleFee ?? null,
          deliveryFee: r.pointDeliveryFee ?? null,
        }),
      }
    })

    return NextResponse.json({
      reservations: reservationsWithDepotAmount,
      pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    })
  } catch (err) {
    console.error("[admin/reservations] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des réservations" },
      { status: 500 }
    )
  }
}
