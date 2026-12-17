import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { disponibilite, reservation, adminAction } from "@/db/schema"
import { eq, count, and, inArray } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"

/**
 * DELETE /api/admin/disponibilites/[id]
 * Supprime une disponibilité par un administrateur.
 *
 * Règles de sécurité :
 * - L'admin doit avoir le module 'disponibilites'.
 * - Les disponibilités liées à des réservations actives (confirmed, pending)
 *   bloquent la suppression.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("disponibilites")
    if (!staff) {
      return NextResponse.json(
        { error: "Non autorisé" },
        { status: 403 }
      )
    }
    const admin = staff.user

    const { id } = await params

    // Vérifier que la disponibilité existe
    const [existing] = await db
      .select({ id: disponibilite.id, brand: disponibilite.brand, format: disponibilite.format, pointId: disponibilite.pointId })
      .from(disponibilite)
      .where(eq(disponibilite.id, id))
      .limit(1)

    if (!existing) {
      return NextResponse.json(
        { error: "Disponibilité introuvable" },
        { status: 404 }
      )
    }

    // Vérifier s'il existe des réservations actives qui bloquent la suppression.
    const activeReservations = await db
      .select({ count: count() })
      .from(reservation)
      .where(
        and(
          eq(reservation.disponibiliteId, id),
          inArray(reservation.status, ["confirmed", "pending"])
        )
      )

    const activeReservationCount = Number(activeReservations[0]?.count ?? 0)
    if (activeReservationCount > 0) {
      return NextResponse.json(
        {
          error:
            "Impossible de supprimer cette disponibilité : elle possède des réservations en cours (confirmées ou en attente). Veuillez d'abord les traiter.",
          hasActiveReservations: true,
          activeReservationCount,
        },
        { status: 409 }
      )
    }

    // Supprimer la disponibilité.
    await db.delete(disponibilite).where(eq(disponibilite.id, id))

    // Traçabilité
    try {
      await db.insert(adminAction).values({
        id: crypto.randomUUID(),
        adminId: admin.id,
        targetType: "disponibilite",
        targetId: id,
        action: "delete",
        details: JSON.stringify({
          brand: existing.brand,
          format: existing.format,
          pointId: existing.pointId,
        }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // ignore
    }

    return NextResponse.json({
      ok: true,
      message: "Disponibilité supprimée avec succès",
    })
  } catch (err) {
    console.error("[admin/disponibilites/[id] DELETE] error:", err)

    const isDev = process.env.NODE_ENV !== "production"

    let errorMessage = "Erreur lors de la suppression de la disponibilité"
    let errorDetails: Record<string, unknown> | undefined

    if (isDev && err instanceof Error) {
      errorMessage = err.message
      errorDetails = {
        name: err.name,
        stack: err.stack,
        cause: err.cause,
      }

      const pgError = err as unknown as {
        code?: string
        constraint?: string
        detail?: string
        table?: string
        column?: string
      }
      if (pgError.code) {
        errorDetails.pgCode = pgError.code
        errorDetails.pgConstraint = pgError.constraint
        errorDetails.pgDetail = pgError.detail
        errorDetails.pgTable = pgError.table
        errorDetails.pgColumn = pgError.column

        switch (pgError.code) {
          case "23503":
            errorMessage =
              "Cette disponibilité ne peut pas être supprimée : elle est référencée par d'autres données."
            break
          case "42P01":
            errorMessage = "Table de base de données introuvable. Migration requise."
            break
          case "42703":
            errorMessage = `Colonne manquante en base: ${pgError.column ?? "inconnue"}. Migration requise.`
            break
          case "08006":
          case "08001":
            errorMessage = "Perte de connexion à la base de données. Réessayez."
            break
        }
      }
    }

    return NextResponse.json(
      { error: errorMessage, details: errorDetails },
      { status: 500 }
    )
  }
}
