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

    // RÈGLES DE SUPPRESSION :
    // - Client propriétaire : peut supprimer si confirmed, cancelled, ou expired
    //   NE PEUT PAS supprimer si collected (déjà retirée physiquement)
    // - Vendeur : peut supprimer TOUJOURS (même collected) - pour nettoyage historique
    // - Admin : peut tout supprimer (via rôle)

    const isExpired = res.status === "confirmed" && res.reservedAt && new Date(res.reservedAt).getTime() + 24 * 60 * 60 * 1000 < Date.now()

    if (isOwner && !isVendor) {
      // Client : ne peut pas supprimer si collected
      if (currentStatus === "collected") {
        return NextResponse.json(
          { error: "Impossible de supprimer une réservation déjà retirée. Contactez le vendeur." },
          { status: 400 }
        )
      }
      // Client : ne peut supprimer que confirmed, cancelled, expired
      if (!["confirmed", "cancelled"].includes(currentStatus) && !isExpired) {
        return NextResponse.json(
          { error: "Cette réservation ne peut pas être supprimée" },
          { status: 400 }
        )
      }
    }

    // Si confirmed, libérer le stock réservé
    if (currentStatus === "confirmed" && res.disponibiliteId) {
      await db
        .update(disponibilite)
        .set({
          reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${res.quantity})`,
          updatedAt: new Date(),
        })
        .where(eq(disponibilite.id, res.disponibiliteId))
    }

    // Supprimer la réservation (hard delete)
    await db
      .delete(reservation)
      .where(eq(reservation.id, id))

    // Invalider les caches
    await invalidateOnReservationChange(res.userId, res.vendorId)
    if (res.vendorId) await invalidateOnAvailabilityChange(res.vendorId)

    return NextResponse.json({
      ok: true,
      message: "Réservation supprimée",
      deletedCode: res.reservationCode,
    })
  } catch (err) {
    console.error("[reservation/DELETE] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la suppression" },
      { status: 500 }
    )
  }
}