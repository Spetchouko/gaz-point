import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, pointDeVente, disponibilite, user } from "@/db/schema"
import { eq, and } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import { isValidReservationCodeLength } from "@/lib/reservation-code"
import { calculateDepotTotal, type ReservationServiceType } from "@/lib/reservation-amount"
import { buildNotificationLink, createNotification } from "@/lib/notifications"
import { invalidateOnReservationChange } from "@/lib/server-cache"

/**
 * Vérification manuelle d'une réservation par le vendeur.
 *
 * Cette endpoint est appelée lorsque le vendeur confirme explicitement la
 * vérification d'un ticket de réservation. Elle met à jour :
 *  - is_verified = true
 *  - verified_at = date/heure de la vérification
 *  - verified_by = ID du vendeur effectuant la vérification
 *
 * Une réservation nouvellement créée est enregistrée avec
 * is_verified = false. Elle ne peut passer dans "Réservations vérifiées"
 * qu'après cet appel explicite.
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

    const body = (await req.json().catch(() => null)) as { code?: string } | null
    const code = body?.code?.trim().toUpperCase()

    if (!code || !isValidReservationCodeLength(code)) {
      return NextResponse.json(
        { error: "Code de réservation invalide" },
        { status: 400 }
      )
    }

    // 1. Récupérer la réservation avec ses relations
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
        isVerified: reservation.isVerified,
        verifiedAt: reservation.verifiedAt,
        reservedAt: reservation.reservedAt,
        collectedAt: reservation.collectedAt,
        cancelledAt: reservation.cancelledAt,
        expiresAt: reservation.expiresAt,
        pointVendorId: pointDeVente.vendorId,
        dispoPrice: disponibilite.price,
        pointDeliveryFee: pointDeVente.deliveryFee,
        pointExchangeFee: pointDeVente.exchangeFee,
        pointGasSaleFee: pointDeVente.gasSaleFee,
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

    // 2. Vérifier que la réservation appartient au point de vente du vendeur
    if (res.pointVendorId !== user.id) {
      return NextResponse.json(
        { error: "Cette réservation ne concerne pas votre dépôt" },
        { status: 403 }
      )
    }

    // 3. Vérifier que le ticket n'est pas déjà vérifié
    if (res.isVerified) {
      return NextResponse.json(
        { error: "Ce ticket a déjà été vérifié" },
        { status: 409 }
      )
    }

    // 4. Vérifier que le ticket n'est pas annulé
    if (res.status === "cancelled") {
      return NextResponse.json(
        { error: "Ce ticket a été annulé et ne peut pas être vérifié" },
        { status: 409 }
      )
    }

    // 5. Vérifier que le ticket n'est pas déjà terminé (collecté)
    if (res.status === "collected") {
      return NextResponse.json(
        { error: "Ce ticket a déjà été terminé et ne peut pas être vérifié" },
        { status: 409 }
      )
    }

    // 6. Vérifier que le ticket n'est pas expiré
    const isExpired = res.expiresAt && new Date(res.expiresAt) < new Date()
    if (isExpired) {
      return NextResponse.json(
        { error: "Ce ticket a expiré et ne peut pas être vérifié" },
        { status: 409 }
      )
    }

    // 7. Effectuer la vérification de manière atomique (UPDATE conditionnel)
    const now = new Date()
    const [updated] = await db
      .update(reservation)
      .set({
        isVerified: true,
        verifiedAt: now,
        verifiedBy: user.id,
        status: "confirmed",
        updatedAt: now,
      })
      .where(
        and(
          eq(reservation.id, res.id),
          eq(reservation.isVerified, false)
        )
      )
      .returning({ id: reservation.id, reservationCode: reservation.reservationCode })

    if (!updated) {
      return NextResponse.json(
        { error: "Ce ticket a déjà été vérifié par un autre vendeur" },
        { status: 409 }
      )
    }

    // 8. Notifier le client de la vérification
    await createNotification({
      userId: res.userId,
      type: "reservation",
      title: "Réservation vérifiée",
      message: `Votre réservation ${res.reservationCode} a été vérifiée par le vendeur.`,
      link: buildNotificationLink("reservation", res.id, "client-reservations"),
    })

    // 9. Invalider les caches liés
    await invalidateOnReservationChange(res.userId, res.vendorId)

    // 10. Calculer depotAmount pour la réponse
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
      verified: true,
      reservation: {
        ...res,
        isVerified: true,
        verifiedAt: now.toISOString(),
        verifiedBy: user.id,
        status: res.status,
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
