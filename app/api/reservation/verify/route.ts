import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, pointDeVente, disponibilite } from "@/db/schema"
import { eq } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import { isValidReservationCodeLength } from "@/lib/reservation-code"
import { calculateDepotTotal, type ReservationServiceType } from "@/lib/reservation-amount"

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

    const body = (await req.json().catch(() => null)) as { code?: string } | null
    const code = body?.code?.trim().toUpperCase()

    if (!code || !isValidReservationCodeLength(code)) {
      return NextResponse.json(
        { error: "Code de réservation invalide" },
        { status: 400 }
      )
    }

    const [res] = await db
      .select({
        id: reservation.id,
        userId: reservation.userId,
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
        // Pour depotAmount
        dispoPrice: disponibilite.price,
        pointDeliveryFee: pointDeVente.deliveryFee,
        pointExchangeFee: pointDeVente.exchangeFee,
        pointGasSaleFee: pointDeVente.gasSaleFee,
        pointVendorId: pointDeVente.vendorId,
        reservationFee: reservation.reservationFee,
        deliveryFee: reservation.deliveryFee,
        gasPrice: reservation.gasPrice,
        exchangeFee: reservation.exchangeFee,
        gasSaleFee: reservation.gasSaleFee,
        deliveryMode: reservation.deliveryMode,
      })
      .from(reservation)
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .leftJoin(disponibilite, eq(reservation.disponibiliteId, disponibilite.id))
      .where(eq(reservation.reservationCode, code))
      .limit(1)

    if (!res) {
      return NextResponse.json(
        { error: "Code de réservation introuvable" },
        { status: 404 }
      )
    }

    // Verify the reservation belongs to this vendor's point (déjà vérifié par la jointure ci-dessus)
    if (res.pointVendorId !== user.id) {
      return NextResponse.json(
        { error: "Cette réservation ne concerne pas votre dépôt" },
        { status: 403 }
      )
    }

    // Check if expired
    const isExpired = res.expiresAt && new Date(res.expiresAt) < new Date()
    const effectiveStatus = isExpired && res.status === "confirmed" ? "expired" : res.status

    // Calculer depotAmount
    // Pour les réservations existantes, on détermine le serviceType depuis amountType :
    // - "consigne" avec gasSaleFee > 0 → gasSale (bouteille complète)
    // - exchangeFee > 0 → exchange
    // - défaut → recharge
    const serviceType: ReservationServiceType =
      res.amountType === "consigne" && (res.pointGasSaleFee ?? 0) > 0
        ? "gasSale"
        : (res.pointExchangeFee ?? 0) > 0
        ? "exchange"
        : "recharge"

    const depotAmount = calculateDepotTotal({
      serviceType,
      gasPrice: res.dispoPrice,
      quantity: res.quantity,
      exchangeFee: res.pointExchangeFee ?? null,
      gasSaleFee: res.pointGasSaleFee ?? null,
      deliveryFee: res.pointDeliveryFee ?? null,
    })

    return NextResponse.json({
      ok: true,
      reservation: {
        ...res,
        status: effectiveStatus,
        isExpired,
        depotAmount,
      },
    })
  } catch (err) {
    console.error("[reservation/verify] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la vérification" },
      { status: 500 }
    )
  }
}