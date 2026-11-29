import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/db"
import { reservation, disponibilite } from "@/db/schema"
import { eq, and, inArray, sql } from "drizzle-orm"

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers })

  if (!session?.user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  }

  try {
    const body = (await req.json().catch(() => null)) as { ids?: string[]; all?: boolean } | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const whereBase = eq(reservation.userId, session.user.id)
    // Seules les réservations terminées peuvent être supprimées par le client
    const allowedStatuses = ["confirmed", "cancelled", "expired"]
    const statusCondition = inArray(reservation.status, allowedStatuses)

    if (body.all === true) {
      // Récupérer les réservations à supprimer pour libérer le stock
      const toDelete = await db
        .select({ 
          id: reservation.id, 
          disponibiliteId: reservation.disponibiliteId, 
          quantity: reservation.quantity, 
          status: reservation.status 
        })
        .from(reservation)
        .where(and(whereBase, statusCondition))

      if (toDelete.length === 0) {
        return NextResponse.json({ ok: true, message: "Aucune réservation éligible à supprimer", count: 0 })
      }

      // Libérer le stock pour les confirmées
      const confirmedToDelete = toDelete.filter((d) => d.status === "confirmed")
      for (const d of confirmedToDelete) {
        if (d.disponibiliteId) {
          await db
            .update(disponibilite)
            .set({
              reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${d.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(disponibilite.id, d.disponibiliteId))
        }
      }

      // Supprimer toutes les réservations éligibles
      const deleted = await db
        .delete(reservation)
        .where(and(whereBase, inArray(reservation.status, allowedStatuses)))
        .returning({ id: reservation.id })

      return NextResponse.json({ ok: true, message: `${deleted.length} réservation(s) supprimée(s)`, count: deleted.length })
    }

    if (body.ids && body.ids.length > 0) {
      // Supprimer des IDs spécifiques (seulement si éligibles)
      const toDelete = await db
        .select({ 
          id: reservation.id, 
          disponibiliteId: reservation.disponibiliteId, 
          quantity: reservation.quantity, 
          status: reservation.status 
        })
        .from(reservation)
        .where(and(whereBase, inArray(reservation.id, body.ids), inArray(reservation.status, ["confirmed", "cancelled", "expired"])))

      if (toDelete.length === 0) {
        return NextResponse.json({ ok: true, message: "Aucune réservation éligible à supprimer", count: 0 })
      }

      // Libérer le stock pour les confirmées
      const confirmedToDelete = toDelete.filter((d) => d.status === "confirmed")
      for (const d of confirmedToDelete) {
        if (d.disponibiliteId) {
          await db
            .update(disponibilite)
            .set({
              reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${d.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(disponibilite.id, d.disponibiliteId))
        }
      }

      const idsToDelete = toDelete.map((d) => d.id)

      await db
        .delete(reservation)
        .where(and(whereBase, inArray(reservation.id, idsToDelete)))

      return NextResponse.json({ ok: true, message: `${idsToDelete.length} réservation(s) supprimée(s)`, count: idsToDelete.length })
    }

    return NextResponse.json({ error: "Aucun ID fourni" }, { status: 400 })
  } catch (error) {
    console.error("[POST /api/reservation/bulk-delete] Error:", error)
    return NextResponse.json(
      { error: "Erreur lors de la suppression en masse" },
      { status: 500 }
    )
  }
}