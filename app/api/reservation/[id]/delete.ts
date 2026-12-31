import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, disponibilite, pointDeVente } from "@/db/schema"
import { eq, and, sql } from "drizzle-orm"
import { getCurrentUser } from "@/lib/session"
import { serverCache, invalidateOnReservationChange, invalidateOnAvailabilityChange } from "@/lib/server-cache"

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }

    const { id } = await params

    // Récupérer la réservation avec infos nécessaires
    const [res] = await db
      .select({
        id: reservation.id,
        userId: reservation.userId,
        vendorId: reservation.vendorId,
        pointId: reservation.pointId,
        disponibiliteId: reservation.disponibiliteId,
        quantity: reservation.quantity,
        status: reservation.status,
        reservedAt: reservation.reservedAt,
        reservationCode: reservation.reservationCode,
        pointName: pointDeVente.name,
      })
      .from(reservation)
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .where(eq(reservation.id, id))
      .limit(1)

    if (!res) {
      return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 })
    }

    // Vérifier l'autorisation
    const isOwner = res.userId === currentUser.id
    const isVendor = res.vendorId === currentUser.id

    if (!isOwner && !isVendor) {
      return NextResponse.json(
        { error: "Non autorisé à supprimer cette réservation" },
        { status: 403 }
      )
    }

    const currentStatus = res.status

    // RÈGLES DE SUPPRESSION / MASQUAGE :
    // - Client propriétaire : peut masquer la réservation de son propre historique
    //   en définissant client_hidden_at. NE supprime pas la réservation du système.
    //   - Si non vérifiée par le vendeur : annulation complète avec libération de stock
    //   - Si vérifiée par le vendeur : masquage personnel seulement, pas de libération de stock
    // - Vendeur : peut supprimer définitivement (hard delete) pour nettoyage historique
    // - Admin : peut tout supprimer (via rôle - non implémenté ici, gestion par middleware)

    const isExpired = res.status === "confirmed" && res.reservedAt && new Date(res.reservedAt).getTime() + 24 * 60 * 60 * 1000 < Date.now()

    if (isOwner && !isVendor) {
      // Client : masquage logique du historique personnel
      // Le client peut toujours masquer une réservation de son affichage personnel
      // Quelle que soit son statut. Cela ne supprime pas la réservation du système.

      // Mise en masque logique : définir clientHiddenAt
      await db
        .update(reservation)
        .set({
          clientHiddenAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(reservation.id, id))

      // Invalider les caches
      await invalidateOnReservationChange(res.userId, res.vendorId)
      if (res.vendorId) await invalidateOnAvailabilityChange(res.vendorId)

      return NextResponse.json({
        ok: true,
        message: "Réservation masquée de votre historique personnel",
        hiddenCode: res.reservationCode,
        // Indiquer que c'est un masquage, pas une suppression
        // Le statut métier de la réservation est préservé
      })
    }

    if (isVendor) {
      // Vendeur : suppression dure (hard delete) pour nettoyage historique
      // Libérer le stock réservé si la réservation était confirmée
      if (currentStatus === "confirmed" && res.disponibiliteId) {
        await db
          .update(disponibilite)
          .set({
            reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${res.quantity})`,
            updatedAt: new Date(),
          })
          .where(eq(disponibilite.id, res.disponibiliteId))
      }

      // Supprimer la réservation définitivement
      await db
        .delete(reservation)
        .where(eq(reservation.id, id))

      // Invalider les caches
      await invalidateOnReservationChange(res.userId, res.vendorId)
      if (res.vendorId) await invalidateOnAvailabilityChange(res.vendorId)

      return NextResponse.json({
        ok: true,
        message: "Réservation supprimée du système",
        deletedCode: res.reservationCode,
      })
    }

    // Pour les autres cas (admin, etc.), revenir au comportement par défaut
    return NextResponse.json({
      ok: false,
      error: "Action non autorisée pour ce type de réservation",
    }, { status: 403 })
  } catch (err) {
    console.error("[reservation/DELETE] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la suppression" },
      { status: 500 }
    )
  }
}