import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, pointDeVente, disponibilite, user } from "@/db/schema"
import { eq, desc, and, inArray, count } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"
import { formatDateTime } from "@/lib/gaz"
import { calculateDepotTotal, type ReservationServiceType } from "@/lib/reservation-amount"
import { buildNotificationLink, createNotification } from "@/lib/notifications"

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
    const pageSize = parseInt(searchParams.get("pageSize") ?? "50", 10) || 50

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
    if (status) {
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
        // Pour calculer depotAmount si non stocké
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
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .leftJoin(disponibilite, eq(reservation.disponibiliteId, disponibilite.id))
      .where(and(...conditions))
      .limit(Math.max(pageSize, 1))
      .offset((page - 1) * pageSize)
      .orderBy(desc(reservation.reservedAt))

    // Add computed status and depotAmount (QR Code généré à la demande uniquement dans le détail)
    const now = new Date()
    const reservationsWithStatus = reservations.map((r) => {
      const isExpired = r.expiresAt && new Date(r.expiresAt) < now
      // Map statuses to the new system
      let effectiveStatus = r.status
      let statusLabel = r.status
      switch (r.status) {
        case "confirmed":
          effectiveStatus = "confirmed"
          statusLabel = "Confirmée"
          break
        case "collected":
          effectiveStatus = "collected"
          statusLabel = "Retirée"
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

      // Calculer le montant total au dépôt (gaz + frais réservation 500 forfaitaire + services)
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
        qrCode: undefined, // QR code généré à la demande dans le détail de réservation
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
    console.error("[reservation/vendor] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des réservations" },
      { status: 500 }
    )
  }
}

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

    const body = (await req.json().catch(() => null)) as {
      action?: string
      reservationId?: string
    } | null

    const action = body?.action
    const reservationId = body?.reservationId

    if (
      !reservationId ||
      typeof reservationId !== "string" ||
      !["confirm", "cancel", "terminee", "en_attente"].includes(action ?? "")
    ) {
      return NextResponse.json({ error: "Action invalide" }, { status: 400 })
    }

    // Récupérer la réservation pour les notifications
    const [res] = await db
      .select({
        id: reservation.id,
        userId: reservation.userId,
        vendorId: reservation.vendorId,
        reservationCode: reservation.reservationCode,
        status: reservation.status,
        quantity: reservation.quantity,
        amount: reservation.amount,
        amountType: reservation.amountType,
      })
      .from(reservation)
      .where(eq(reservation.id, reservationId))
      .limit(1)

    if (!res || res.vendorId !== user.id) {
      return NextResponse.json(
        { error: "Réservation introuvable" },
        { status: 404 }
      )
    }

    const updates: Record<
      string,
      Partial<typeof reservation.$inferInsert>
    > = {
      confirm: { status: "confirmed", collectedAt: null, cancelledAt: null },
      cancel: { status: "cancelled", cancelledAt: new Date() },
      terminee: { status: "terminee", collectedAt: new Date() },
      en_attente: { status: "en_attente" },
    }

    const actionLabels: Record<string, string> = {
      confirm: "confirmée",
      cancel: "annulée",
      terminee: "marquée comme terminée",
      en_attente: "mise en attente",
    }

    const [updated] = await db
      .update(reservation)
      .set(updates[action!])
      .where(
        and(
          eq(reservation.id, reservationId),
          eq(reservation.vendorId, user.id)
        )
      )
      .returning({ id: reservation.id })

    if (!updated) {
      return NextResponse.json(
        { error: "Réservation introuvable" },
        { status: 404 }
      )
    }

    // Notifier le client du changement de statut
    const newStatus = updates[action!].status
    await createNotification({
      userId: res.userId,
      type: "reservation",
      title: `Réservation ${actionLabels[action!]}`,
      message: `Votre réservation ${res.reservationCode} a été ${actionLabels[action!]}. ${newStatus === "confirmed" ? "Elle est maintenant confirmée." : newStatus === "cancelled" ? "Elle a été annulée." : newStatus === "terminee" ? "Elle est maintenant terminée." : "Elle est en attente de traitement."}`,
      link: buildNotificationLink("reservation", res.id, "client-reservations"),
    })

    return NextResponse.json({ ok: true, message: `Réservation ${actionLabels[action!]}` })
  } catch (err) {
    console.error("[reservation/vendor/action] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la mise à jour de la réservation" },
      { status: 500 }
    )
  }
}