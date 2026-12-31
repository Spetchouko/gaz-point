import { NextRequest, NextResponse } from "next/server"
import { and, eq, sql } from "drizzle-orm"
import { db } from "@/db"
import { disponibilite, pointDeVente, reservation, user } from "@/db/schema"
import { getCurrentUser } from "@/lib/session"
import { calculateReservationAmount } from "@/lib/reservation-amount"
import {
  buildNotificationLink,
  createNotification,
} from "@/lib/notifications"
import { invalidateOnReservationChange, invalidateOnAvailabilityChange } from "@/lib/server-cache"
import { hasVendorAccess } from "@/lib/vendor-access"

const MAX_RESERVATION_QUANTITY = 20

type ReservationRouteContext = {
  params: Promise<{ id: string }>
}

/**
 * Récupère les détails complets d'une réservation pour affichage en modale.
 * Vérifie que le vendeur connecté est bien propriétaire de la réservation
 * (via son point de vente). Retourne null si non trouvée ou non autorisée.
 */
async function getReservationDetailForVendor(
  reservationId: string,
  vendorId: string
) {
  const [row] = await db
    .select({
      id: reservation.id,
      userId: reservation.userId,
      vendorId: reservation.vendorId,
      pointId: reservation.pointId,
      disponibiliteId: reservation.disponibiliteId,
      reservationCode: reservation.reservationCode,
      brand: reservation.brand,
      format: reservation.format,
      quantity: reservation.quantity,
      amount: reservation.amount,
      amountType: reservation.amountType,
      status: reservation.status,
      isVerified: reservation.isVerified,
      verifiedAt: reservation.verifiedAt,
      verifiedBy: reservation.verifiedBy,
      reservedAt: reservation.reservedAt,
      collectedAt: reservation.collectedAt,
      cancelledAt: reservation.cancelledAt,
      expiresAt: reservation.expiresAt,
      depotAmount: reservation.depotAmount,
      reservationFee: reservation.reservationFee,
      deliveryFee: reservation.deliveryFee,
      gasPrice: reservation.gasPrice,
      exchangeFee: reservation.exchangeFee,
      gasSaleFee: reservation.gasSaleFee,
      deliveryMode: reservation.deliveryMode,
      estimatedPickupDate: reservation.estimatedPickupDate,
      cancellationDeadline: reservation.cancellationDeadline,
      pointName: pointDeVente.name,
      pointDistrict: pointDeVente.district,
      pointAddress: pointDeVente.address,
      clientName: reservation.clientName,
      clientPhone: reservation.clientPhone,
    })
    .from(reservation)
    .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
    .where(
      and(eq(reservation.id, reservationId), eq(reservation.vendorId, vendorId))
    )
    .limit(1)

  return row ?? null
}

async function getReservationWithDetails(reservationId: string) {
  const [row] = await db
    .select({
      id: reservation.id,
      userId: reservation.userId,
      vendorId: reservation.vendorId,
      pointId: reservation.pointId,
      disponibiliteId: reservation.disponibiliteId,
      reservationCode: reservation.reservationCode,
      brand: reservation.brand,
      format: reservation.format,
      quantity: reservation.quantity,
      amount: reservation.amount,
      amountType: reservation.amountType,
      status: reservation.status,
      reservedAt: reservation.reservedAt,
      expiresAt: reservation.expiresAt,
      pointName: pointDeVente.name,
      pointDistrict: pointDeVente.district,
    })
    .from(reservation)
    .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
    .where(eq(reservation.id, reservationId))
    .limit(1)

  return row
}

function isExpired(expiresAt: Date | null): boolean {
  return !!expiresAt && expiresAt.getTime() < Date.now()
}

interface UpdateReservationBody {
  quantity?: number
  amountType?: "reservation" | "consigne" | "mixed"
  status?: "confirmed" | "cancelled"
}

export async function GET(req: NextRequest, context: ReservationRouteContext) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }

    const { id } = await context.params

    const res = await getReservationDetailForVendor(id, currentUser.id)
    if (!res) {
      return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 })
    }

    // Vérifier que le vendeur a bien un accès dashboard actif
    if (currentUser.role !== "vendor") {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 403 }
      )
    }

    if (!(await hasVendorAccess(currentUser.id))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
    }

    return NextResponse.json({ ok: true, reservation: res })
  } catch (error) {
    console.error("[GET /api/reservation/[id]] error:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, context: ReservationRouteContext) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }

    const { id } = await context.params
    const body = (await req.json().catch(() => null)) as UpdateReservationBody | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const res = await getReservationWithDetails(id)
    if (!res) {
      return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 })
    }

    // Vérifier l'autorisation (client propriétaire OU vendeur du point)
    const isOwner = res.userId === currentUser.id
    const isVendor = res.vendorId === currentUser.id

    if (!isOwner && !isVendor) {
      return NextResponse.json(
        { error: "Non autorisé à modifier cette réservation" },
        { status: 403 }
      )
    }

    // Action en tant que vendeur (et non comme client propriétaire) :
    // exige un accès dashboard actif, payant ou promotionnel.
    if (isVendor && !isOwner && !(await hasVendorAccess(currentUser.id))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
    }

    const currentStatus = res.status

    // Règles selon le statut
    // Client (isOwner && !isVendor) : ne peut modifier que confirmed (non expiré)
    // Vendeur (isVendor) : peut modifier confirmed ET collected (quantité, amountType)
    if (currentStatus === "collected" && isOwner && !isVendor) {
      return NextResponse.json(
        { error: "Impossible de modifier une réservation déjà retirée" },
        { status: 400 }
      )
    }

    // Vendeur peut modifier collected, mais seulement quantity et amountType
    if (currentStatus === "collected" && isVendor && !isOwner) {
      // Vérifier qu'on ne touche qu'à quantity et amountType
      const allowedFields = ["quantity", "amountType"]
      const requestedFields = Object.keys(body)
      const hasForbiddenFields = requestedFields.some(f => !allowedFields.includes(f))
      if (hasForbiddenFields) {
        return NextResponse.json(
          { error: "Sur une réservation récupérée, seul la quantité et le type de montant peuvent être modifiés" },
          { status: 400 }
        )
      }
    }

    if (currentStatus === "cancelled") {
      return NextResponse.json(
        { error: "Impossible de modifier une réservation annulée" },
        { status: 400 }
      )
    }

    // Expirée : seul le vendeur peut réactiver
    if (isExpired(res.expiresAt) && currentStatus === "confirmed" && isOwner && !isVendor) {
      return NextResponse.json(
        { error: "Cette réservation a expiré. Contactez le vendeur." },
        { status: 400 }
      )
    }

    // Préparer les mises à jour
    const updates: Partial<typeof reservation.$inferInsert> = {
      updatedAt: new Date(),
    }

    let stockDelta = 0

    // Changement de quantité
    if (body.quantity !== undefined && body.quantity !== res.quantity) {
      const newQuantity = body.quantity
      if (typeof newQuantity !== "number" || !Number.isInteger(newQuantity) || newQuantity < 1 || newQuantity > MAX_RESERVATION_QUANTITY) {
        return NextResponse.json(
          { error: `Quantité invalide (entre 1 et ${MAX_RESERVATION_QUANTITY})` },
          { status: 400 }
        )
      }

      stockDelta = newQuantity - res.quantity

      // Vérifier stock si augmentation
      if (stockDelta > 0 && res.disponibiliteId) {
        const [dispo] = await db
          .select({
            quantity: disponibilite.quantity,
            reservedQuantity: disponibilite.reservedQuantity,
          })
          .from(disponibilite)
          .where(eq(disponibilite.id, res.disponibiliteId))
          .limit(1)

        if (dispo && dispo.quantity !== null) {
          const available = dispo.quantity - (dispo.reservedQuantity ?? 0)
          if (available < stockDelta) {
            return NextResponse.json(
              { error: "Stock insuffisant pour augmenter la quantité" },
              { status: 400 }
            )
          }
        }
      }

      updates.quantity = newQuantity
    }

    // Changement de type de montant
    if (body.amountType && body.amountType !== res.amountType) {
      updates.amountType = body.amountType
      const qty = body.quantity ?? res.quantity
      const newAmount = calculateReservationAmount(qty)
      if (newAmount !== null) {
        updates.amount = newAmount
      }
    }

    // Changement de statut (confirmed <-> cancelled seulement)
    if (body.status && body.status !== currentStatus) {
      if ((body.status as string) === "collected") {
        return NextResponse.json(
          { error: "Utilisez l'endpoint /collect pour marquer comme retirée" },
          { status: 400 }
        )
      }
      if (body.status === "cancelled") {
        if (currentStatus === "collected") {
          return NextResponse.json(
            { error: "Impossible d'annuler une réservation déjà retirée" },
            { status: 400 }
          )
        }
        updates.status = "cancelled"
        updates.cancelledAt = new Date()
      } else if (body.status === "confirmed" && currentStatus === "cancelled") {
        // Réactiver (seulement vendeur)
        if (!isVendor) {
          return NextResponse.json(
            { error: "Seul le vendeur peut réactiver une réservation annulée" },
            { status: 403 }
          )
        }
        updates.status = "confirmed"
        updates.cancelledAt = null
      }
    }

    // Appliquer les mises à jour stock si quantité changée
    if (stockDelta !== 0 && res.disponibiliteId) {
      if (stockDelta > 0) {
        const [stockUpdated] = await db
          .update(disponibilite)
          .set({
            reservedQuantity: sql`${disponibilite.reservedQuantity} + ${stockDelta}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(disponibilite.id, res.disponibiliteId),
              sql`${disponibilite.quantity} - ${disponibilite.reservedQuantity} >= ${stockDelta}`
            )
          )
          .returning({ id: disponibilite.id })

        if (!stockUpdated) {
          return NextResponse.json(
            { error: "Stock insuffisant pour augmenter la quantité réservée" },
            { status: 409 }
          )
        }
      } else {
        // Diminution
        const decrease = Math.abs(stockDelta)
        await db
          .update(disponibilite)
          .set({
            reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${decrease})`,
            updatedAt: new Date(),
          })
          .where(eq(disponibilite.id, res.disponibiliteId))
      }
    }

    // Libère le stock réservé quand la réservation est annulée.
    // Le PATCH client d'annulation (et l'action vendeur) passent par ici :
    // sans cette libération, le stock reste bloqué indûment.
    if (body.status === "cancelled" && res.disponibiliteId) {
      await db
        .update(disponibilite)
        .set({
          reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${res.quantity})`,
          updatedAt: new Date(),
        })
        .where(eq(disponibilite.id, res.disponibiliteId))
        .catch(() => undefined)
    }

    // Mettre à jour la réservation
    const [updated] = await db
      .update(reservation)
      .set(updates)
      .where(eq(reservation.id, id))
      .returning({
        id: reservation.id,
        reservationCode: reservation.reservationCode,
        status: reservation.status,
        quantity: reservation.quantity,
        amount: reservation.amount,
        amountType: reservation.amountType,
        updatedAt: reservation.updatedAt,
      })

    if (!updated) {
      // Compensation stock si échec
      if (stockDelta > 0 && res.disponibiliteId) {
        await db
          .update(disponibilite)
          .set({
            reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${stockDelta})`,
            updatedAt: new Date(),
          })
          .where(eq(disponibilite.id, res.disponibiliteId))
          .catch(() => undefined)
      }
      return NextResponse.json(
        { error: "La réservation n'a plus pu être modifiée" },
        { status: 409 }
      )
    }

    // Notifications
    await createNotification({
      userId: res.userId,
      type: "reservation",
      title: "Réservation modifiée",
      message: `Votre réservation ${res.reservationCode} a été modifiée: ${updated.quantity} bouteille(s), ${updated.amount.toLocaleString("fr-FR")} FCFA à régler au dépôt.`,
      link: buildNotificationLink("reservation", id, "client-reservations"),
    })

    if (res.vendorId) {
      await createNotification({
        userId: res.vendorId,
        type: "reservation",
        title: "Réservation modifiée",
        message: `La réservation ${res.reservationCode} a été modifiée: ${updated.quantity} bouteille(s), ${updated.amount.toLocaleString("fr-FR")} FCFA.`,
        link: buildNotificationLink("reservation", id, "vendor-reservations"),
      })
    }

    // Invalider les caches
    await invalidateOnReservationChange(res.userId, res.vendorId)
    if (res.vendorId) await invalidateOnAvailabilityChange(res.vendorId)

    return NextResponse.json({ ok: true, reservation: updated })
  } catch (error) {
    console.error("Erreur modification réservation:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, context: ReservationRouteContext) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }

    const { id } = await context.params

    const res = await getReservationWithDetails(id)
    if (!res) {
      return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 })
    }

    const isOwner = res.userId === currentUser.id
    const isVendor = res.vendorId === currentUser.id

    // Vérifier rôle admin
    const [currentUserFull] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, currentUser.id))
      .limit(1)
    const isAdmin = currentUserFull?.role === "admin"

    if (!isOwner && !isVendor && !isAdmin) {
      return NextResponse.json(
        { error: "Non autorisé à supprimer cette réservation" },
        { status: 403 }
      )
    }

    // Suppression en tant que vendeur (ni propriétaire client, ni admin) :
    // exige un accès dashboard actif, payant ou promotionnel.
    if (isVendor && !isOwner && !isAdmin && !(await hasVendorAccess(currentUser.id))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
    }

    const currentStatus = res.status

    // RÈGLES DE SUPPRESSION :
    // - Admin : tout supprimer (y compris collected)
    // - Vendeur : tout supprimer (y compris collected) - pour nettoyage/historique
    // - Client : confirmed, cancelled, expired (PAS collected)

    if (isOwner && !isVendor && !isAdmin) {
      // Client ne peut PAS supprimer collected
      if (currentStatus === "collected") {
        return NextResponse.json(
          { error: "Impossible de supprimer une réservation déjà retirée. Contactez le vendeur." },
          { status: 400 }
        )
      }
      // Client : confirmed (non expiré), cancelled, expired
      if (!["confirmed", "cancelled", "expired"].includes(currentStatus)) {
        return NextResponse.json(
          { error: "Cette réservation ne peut pas être supprimée. Seules les réservations confirmées, annulées ou expirées peuvent l'être." },
          { status: 400 }
        )
      }
    }

    // Vendeur/Admin : peuvent tout supprimer, y compris collected
    // Pas de restriction supplémentaire

    // Si confirmed, libérer le stock
    if (currentStatus === "confirmed" && res.disponibiliteId) {
      await db
        .update(disponibilite)
        .set({
          reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${res.quantity})`,
          updatedAt: new Date(),
        })
        .where(eq(disponibilite.id, res.disponibiliteId))
    }

    // Hard delete
    await db
      .delete(reservation)
      .where(eq(reservation.id, id))

    // Notifier
    if (isOwner) {
      await createNotification({
        userId: res.userId,
        type: "reservation",
        title: "Réservation supprimée",
        message: `La réservation ${res.reservationCode} a été supprimée de votre historique.`,
        link: buildNotificationLink("reservation", id, "client-reservations"),
      })
    }
    if (res.vendorId && !isOwner) {
      await createNotification({
        userId: res.vendorId,
        type: "reservation",
        title: "Réservation supprimée",
        message: `La réservation ${res.reservationCode} a été supprimée par ${isVendor ? "le vendeur" : isAdmin ? "un administrateur" : "le client"}.`,
        link: buildNotificationLink("reservation", id, "vendor-reservations"),
      })
    }

    // Invalider les caches
    await invalidateOnReservationChange(res.userId, res.vendorId)
    if (res.vendorId) await invalidateOnAvailabilityChange(res.vendorId)

    return NextResponse.json({
      ok: true,
      message: "Réservation supprimée",
      deletedCode: res.reservationCode,
    })
  } catch (error) {
    console.error("Erreur suppression réservation:", error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}