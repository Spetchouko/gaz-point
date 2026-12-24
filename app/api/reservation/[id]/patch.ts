import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, disponibilite, pointDeVente } from "@/db/schema"
import { eq, and, sql } from "drizzle-orm"
import { getCurrentUser } from "@/lib/session"
import { serverCache, invalidateOnReservationChange, invalidateOnAvailabilityChange } from "@/lib/server-cache"

interface UpdateReservationBody {
  quantity?: number
  amountType?: "reservation" | "consigne" | "mixed"
  status?: "confirmed" | "cancelled"
  // Note: on ne permet pas de passer à "collected" ici (c'est fait via /collect)
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }

    const { id } = await params
    const body = (await req.json().catch(() => null)) as UpdateReservationBody | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    // Récupérer la réservation avec infos nécessaires
    const [res] = await db
      .select({
        id: reservation.id,
        userId: reservation.userId,
        vendorId: reservation.vendorId,
        pointId: reservation.pointId,
        disponibiliteId: reservation.disponibiliteId,
        quantity: reservation.quantity,
        amount: reservation.amount,
        amountType: reservation.amountType,
        status: reservation.status,
        reservedAt: reservation.reservedAt,
        expiresAt: reservation.expiresAt,
        pointName: pointDeVente.name,
      })
      .from(reservation)
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .where(eq(reservation.id, id))
      .limit(1)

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

    // Règles de modification selon le statut actuel
    const currentStatus = res.status

    // Si déjà collectée, seul le vendeur peut modifier (quantité, amountType)
    // Le client ne peut plus rien modifier
    if (currentStatus === "collected" && isOwner && !isVendor) {
      return NextResponse.json(
        { error: "Impossible de modifier une réservation déjà retirée" },
        { status: 400 }
      )
    }

    // Si annulée, personne ne peut modifier
    if (currentStatus === "cancelled") {
      return NextResponse.json(
        { error: "Impossible de modifier une réservation annulée" },
        { status: 400 }
      )
    }

    // Si expirée, seul le vendeur peut la réactiver
    const isExpired = res.expiresAt && new Date(res.expiresAt) < new Date()
    if (isExpired && currentStatus === "confirmed" && isOwner && !isVendor) {
      return NextResponse.json(
        { error: "Cette réservation a expiré. Contactez le vendeur." },
        { status: 400 }
      )
    }

    // Préparer les mises à jour
    const updates: Partial<typeof reservation.$inferInsert> = {
      updatedAt: new Date(),
    }

    // Changement de quantité
    if (body.quantity !== undefined && body.quantity !== res.quantity) {
      const newQuantity = body.quantity
      if (typeof newQuantity !== "number" || !Number.isInteger(newQuantity) || newQuantity < 1 || newQuantity > 20) {
        return NextResponse.json(
          { error: "Quantité invalide (entre 1 et 20)" },
          { status: 400 }
        )
      }

      // Si on augmente la quantité, vérifier le stock disponible
      if (newQuantity > res.quantity && res.disponibiliteId) {
        const diff = newQuantity - res.quantity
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
          if (available < diff) {
            return NextResponse.json(
              { error: "Stock insuffisant pour augmenter la quantité" },
              { status: 400 }
            )
          }
        }

        // Mettre à jour le stock réservé
        await db
          .update(disponibilite)
          .set({
            reservedQuantity: sql`${disponibilite.reservedQuantity} + ${diff}`,
            updatedAt: new Date(),
          })
          .where(eq(disponibilite.id, res.disponibiliteId))
      }

      // Si on diminue la quantité, libérer le stock
      if (newQuantity < res.quantity && res.disponibiliteId) {
        const diff = res.quantity - newQuantity
        await db
          .update(disponibilite)
          .set({
            reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${diff})`,
            updatedAt: new Date(),
          })
          .where(eq(disponibilite.id, res.disponibiliteId))
      }

      updates.quantity = newQuantity
    }

    // Changement de type de montant (réservation / consigne / mixte)
    if (body.amountType && body.amountType !== res.amountType) {
      updates.amountType = body.amountType
      // Recalculer le montant si quantité définie
      const qty = body.quantity ?? res.quantity
      const { calculateReservationAmount } = await import("@/lib/reservation-amount")
      const newAmount = calculateReservationAmount(qty)
      if (newAmount !== null) {
        updates.amount = newAmount
      }
    }

    // Changement de statut (seulement confirmed <-> cancelled, pas collected)
    if (body.status && body.status !== currentStatus) {
      if ((body.status as string) === "collected") {
        return NextResponse.json(
          { error: "Utilisez l'endpoint /collect pour marquer comme retirée" },
          { status: 400 }
        )
      }
      if (body.status === "cancelled") {
        // Vérifier qu'on peut annuler
        if (currentStatus === "collected") {
          return NextResponse.json(
            { error: "Impossible d'annuler une réservation déjà retirée" },
            { status: 400 }
          )
        }
        updates.status = "cancelled"
        updates.cancelledAt = new Date()
      } else if (body.status === "confirmed" && currentStatus === "cancelled") {
        // Réactiver une réservation annulée (seulement vendeur)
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

    // Appliquer les mises à jour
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
      return NextResponse.json({ error: "Échec de la mise à jour" }, { status: 500 })
    }

    // Invalider les caches
    await invalidateOnReservationChange(res.userId, res.vendorId)
    if (res.vendorId) await invalidateOnAvailabilityChange(res.vendorId)

    return NextResponse.json({ ok: true, reservation: updated })
  } catch (err) {
    console.error("[reservation/PATCH] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la modification" },
      { status: 500 }
    )
  }
}