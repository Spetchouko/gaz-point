import { NextResponse } from "next/server"
import { and, eq, inArray } from "drizzle-orm"
import { db } from "@/db"
import { disponibilite, pointDeVente, reservation } from "@/db/schema"
import { invalidateOnAvailabilityChange } from "@/lib/server-cache"
import {
  normalizeAvailabilityIdList,
  planAvailabilityDeletion,
} from "@/lib/vendor-availability-delete-rules"

export type VendorAvailabilityDeleteResult =
  | {
      ok: true
      deletedIds: string[]
      deletedCount: number
      skippedCount: number
    }
  | {
      ok: false
      status: 400 | 403 | 409 | 500
      error: string
      blockedIds?: string[]
    }

const INVALID_MESSAGE =
  "La sélection est invalide. Sélectionnez au moins une disponibilité et réessayez."
const FORBIDDEN_MESSAGE =
  "Suppression non autorisée. Seules vos disponibilités peuvent être supprimées."
const BLOCKED_MESSAGE =
  "Certaines disponibilités sont liées à une réservation active ou à un stock encore réservé. Terminez ou annulez ces réservations avant de supprimer."
const ERROR_MESSAGE =
  "Impossible de supprimer les disponibilités. Vos données sont intactes. Réessayez."

function normalizeErrorMessage(reason: "empty" | "invalid" | "too_many"): string {
  if (reason === "too_many") {
    return "Trop de disponibilités sélectionnées. Limitez la sélection à 200 éléments."
  }
  return INVALID_MESSAGE
}

export async function deleteVendorAvailabilities(
  vendorId: string,
  requestedIds: unknown
): Promise<VendorAvailabilityDeleteResult> {
  const normalized = normalizeAvailabilityIdList(requestedIds)
  if (!normalized.ok) {
    return { ok: false, status: 400, error: normalizeErrorMessage(normalized.reason) }
  }

  try {
    const owned = await db
      .select({
        id: disponibilite.id,
        reservedQuantity: disponibilite.reservedQuantity,
      })
      .from(disponibilite)
      .innerJoin(pointDeVente, eq(disponibilite.pointId, pointDeVente.id))
      .where(
        and(
          eq(disponibilite.vendorId, vendorId),
          eq(pointDeVente.vendorId, vendorId),
          inArray(disponibilite.id, normalized.ids)
        )
      )

    if (owned.length !== normalized.ids.length) {
      return { ok: false, status: 403, error: FORBIDDEN_MESSAGE }
    }

    const reservations = await db
      .select({
        disponibiliteId: reservation.disponibiliteId,
        status: reservation.status,
      })
      .from(reservation)
      .where(inArray(reservation.disponibiliteId, normalized.ids))

    const plan = planAvailabilityDeletion(owned, reservations)
    if (plan.blocked.length > 0) {
      return {
        ok: false,
        status: 409,
        error: BLOCKED_MESSAGE,
        blockedIds: plan.blocked.map((entry) => entry.id),
      }
    }

    const deleted = await db
      .delete(disponibilite)
      .where(
        and(
          eq(disponibilite.vendorId, vendorId),
          inArray(disponibilite.id, plan.deletableIds)
        )
      )
      .returning({ id: disponibilite.id })

    await invalidateOnAvailabilityChange(vendorId)

    const deletedIds = deleted.map((entry) => entry.id)
    return {
      ok: true,
      deletedIds,
      deletedCount: deletedIds.length,
      skippedCount: Math.max(0, plan.deletableIds.length - deletedIds.length),
    }
  } catch (error) {
    console.error("[disponibilite/delete] error:", error)
    return { ok: false, status: 500, error: ERROR_MESSAGE }
  }
}

export function availabilityDeleteResponse(result: VendorAvailabilityDeleteResult) {
  if (result.ok) {
    return NextResponse.json({
      ok: true,
      deletedCount: result.deletedCount,
      deletedIds: result.deletedIds,
      skippedCount: result.skippedCount,
    })
  }

  return NextResponse.json(
    {
      ok: false,
      error: result.error,
      ...(result.blockedIds ? { blockedIds: result.blockedIds } : {}),
    },
    { status: result.status }
  )
}
