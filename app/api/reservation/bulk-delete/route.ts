import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/db"
import { reservation, disponibilite } from "@/db/schema"
import { eq, and, inArray, sql } from "drizzle-orm"
import {
  invalidateOnReservationChange,
  invalidateOnAvailabilityChange,
} from "@/lib/server-cache"
import { hasVendorAccess } from "@/lib/vendor-access"

type ReservationToDelete = {
  id: string
  disponibiliteId: string | null
  quantity: number
  status: string
}

type BulkDeleteBody = {
  ids?: string[]
  all?: boolean
  /**
   * "client" (défaut, historique) : seules les réservations de l'utilisateur,
   * statuts terminés uniquement.
   * "vendor" : seules les réservations dont l'utilisateur est le vendeur,
   * tous statuts (mêmes règles que DELETE /api/reservation/[id] côté vendeur :
   * tout supprimer, y compris collected). Le filtre vendorId garantit que
   * l'appelant ne peut supprimer que ses propres réservations.
   */
  scope?: "client" | "vendor"
}

/** Libère le stock en une mise à jour par disponibilité, jamais une par réservation. */
async function releaseReservedStock(rows: ReservationToDelete[]): Promise<void> {
  const releases = new Map<string, number>()
  for (const row of rows) {
    if (row.status !== "confirmed" || !row.disponibiliteId) continue
    releases.set(
      row.disponibiliteId,
      (releases.get(row.disponibiliteId) ?? 0) + row.quantity
    )
  }
  await Promise.all(
    [...releases.entries()].map(([disponibiliteId, quantity]) =>
      db
        .update(disponibilite)
        .set({
          reservedQuantity: sql`GREATEST(0, ${disponibilite.reservedQuantity} - ${quantity})`,
          updatedAt: new Date(),
        })
        .where(eq(disponibilite.id, disponibiliteId))
    )
  )
}

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers })

  if (!session?.user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  }

  try {
    const body = (await req.json().catch(() => null)) as BulkDeleteBody | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const userId = session.user.id
    const isVendorScope = body.scope === "vendor"

    // Le périmètre vendeur est une fonctionnalité du dashboard : il exige
    // un accès actif (abonnement payant OU accès promotionnel), comme les
    // autres routes vendeur. Le périmètre client reste inchangé.
    if (isVendorScope && !(await hasVendorAccess(userId))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
    }

    // Périmètre de propriété : le client ne supprime que ses réservations,
    // le vendeur uniquement celles de ses points de vente. Aucun mélange.
    const whereBase = isVendorScope
      ? eq(reservation.vendorId, userId)
      : eq(reservation.userId, userId)

    // Seules les réservations terminées peuvent être supprimées par le client.
    // Le vendeur peut tout supprimer (y compris collected), comme en unitaire.
    const allowedStatuses = ["confirmed", "cancelled", "expired"]
    const statusCondition = isVendorScope
      ? undefined
      : inArray(reservation.status, allowedStatuses)

    const scopeConditions = statusCondition ? [whereBase, statusCondition] : [whereBase]

    async function invalidateCaches() {
      if (isVendorScope) {
        await invalidateOnReservationChange(userId, userId)
        await invalidateOnAvailabilityChange(userId)
      } else {
        await invalidateOnReservationChange(userId)
      }
    }

    const selectColumns = {
      id: reservation.id,
      disponibiliteId: reservation.disponibiliteId,
      quantity: reservation.quantity,
      status: reservation.status,
    }

    if (body.all === true) {
      // Récupérer les réservations à supprimer pour libérer le stock
      const toDelete = await db
        .select(selectColumns)
        .from(reservation)
        .where(and(...scopeConditions))

      if (toDelete.length === 0) {
        return NextResponse.json({
          ok: true,
          message: "Aucune réservation éligible à supprimer",
          count: 0,
          deletedIds: [],
        })
      }

      // Libérer le stock en une seule passe groupée par disponibilité
      await releaseReservedStock(toDelete)

      // Supprimer toutes les réservations éligibles du périmètre
      const deleted = await db
        .delete(reservation)
        .where(and(...scopeConditions))
        .returning({ id: reservation.id })

      await invalidateCaches()
      return NextResponse.json({
        ok: true,
        message: `${deleted.length} réservation(s) supprimée(s)`,
        count: deleted.length,
        deletedIds: deleted.map((row) => row.id),
      })
    }

    const requestedIds = Array.isArray(body.ids)
      ? [...new Set(body.ids.filter((id): id is string => typeof id === "string" && id.length > 0))]
      : []

    if (requestedIds.length > 0) {
      // Supprimer des IDs spécifiques, uniquement dans le périmètre de l'appelant
      const idConditions = statusCondition
        ? [whereBase, inArray(reservation.id, requestedIds), statusCondition]
        : [whereBase, inArray(reservation.id, requestedIds)]

      const toDelete = await db
        .select(selectColumns)
        .from(reservation)
        .where(and(...idConditions))

      if (toDelete.length === 0) {
        return NextResponse.json({
          ok: true,
          message: "Aucune réservation éligible à supprimer",
          count: 0,
          deletedIds: [],
        })
      }

      // Libérer le stock en une seule passe groupée par disponibilité
      await releaseReservedStock(toDelete)

      const idsToDelete = toDelete.map((d) => d.id)

      const deleted = await db
        .delete(reservation)
        .where(and(whereBase, inArray(reservation.id, idsToDelete)))
        .returning({ id: reservation.id })

      await invalidateCaches()
      return NextResponse.json({
        ok: true,
        message: `${deleted.length} réservation(s) supprimée(s)`,
        count: deleted.length,
        deletedIds: deleted.map((row) => row.id),
      })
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
