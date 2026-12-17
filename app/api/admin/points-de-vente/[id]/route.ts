import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { pointDeVente, adminAction, user, disponibilite, pointDeVenteTarif, pointDeVenteBouteille, pointDeVenteRating, reservation, avis } from "@/db/schema"
import { eq, count, and, inArray } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"

const pointColumns = {
  id: pointDeVente.id,
  name: pointDeVente.name,
  district: pointDeVente.district,
  address: pointDeVente.address,
  phone: pointDeVente.phone,
  brands: pointDeVente.brands,
  formats: pointDeVente.formats,
  deliveryEnabled: pointDeVente.deliveryEnabled,
  deliveryFee: pointDeVente.deliveryFee,
  exchangeEnabled: pointDeVente.exchangeEnabled,
  gasSaleEnabled: pointDeVente.gasSaleEnabled,
  vendorId: pointDeVente.vendorId,
  vendorName: user.name,
  vendorEmail: user.email,
  isActive: pointDeVente.isActive,
  createdAt: pointDeVente.createdAt,
  updatedAt: pointDeVente.updatedAt,
}

/** GET /api/admin/points-de-vente/[id] — lecture ciblée d'un seul dépôt. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { id } = await params
    const [point] = await db
      .select(pointColumns)
      .from(pointDeVente)
      .leftJoin(user, eq(pointDeVente.vendorId, user.id))
      .where(eq(pointDeVente.id, id))
      .limit(1)

    if (!point) {
      return NextResponse.json({ error: "Point de vente introuvable" }, { status: 404 })
    }

    return NextResponse.json({ point })
  } catch (err) {
    console.error("[admin/points-de-vente/[id] GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération du point de vente" },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/admin/points-de-vente/[id]
 * Modifie les informations d'un point de vente (dépôt) : nom, district, adresse,
 * téléphone, marques, formats, options de service, statut actif.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await params
    const body = (await req.json().catch(() => null)) as {
      name?: string
      district?: string
      address?: string
      phone?: string | null
      brands?: string[]
      formats?: string[]
      deliveryEnabled?: boolean
      deliveryFee?: number
      exchangeEnabled?: boolean
      gasSaleEnabled?: boolean
      isActive?: boolean
      vendorId?: string | null
    } | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const [existing] = await db
      .select({ id: pointDeVente.id, name: pointDeVente.name, vendorId: pointDeVente.vendorId })
      .from(pointDeVente)
      .where(eq(pointDeVente.id, id))
      .limit(1)

    if (!existing) {
      return NextResponse.json({ error: "Point de vente introuvable" }, { status: 404 })
    }

    const updates: Record<string, unknown> = {}
    if (body.name !== undefined) updates.name = body.name
    if (body.district !== undefined) updates.district = body.district
    if (body.address !== undefined) updates.address = body.address
    if (body.phone !== undefined) updates.phone = body.phone || null
    if (body.brands !== undefined) updates.brands = body.brands
    if (body.formats !== undefined) updates.formats = body.formats
    if (body.deliveryEnabled !== undefined) updates.deliveryEnabled = body.deliveryEnabled
    if (body.deliveryFee !== undefined) updates.deliveryFee = body.deliveryFee
    if (body.exchangeEnabled !== undefined) updates.exchangeEnabled = body.exchangeEnabled
    if (body.gasSaleEnabled !== undefined) updates.gasSaleEnabled = body.gasSaleEnabled
    if (body.isActive !== undefined) updates.isActive = body.isActive
    if (body.vendorId !== undefined) updates.vendorId = body.vendorId || null
    updates.updatedAt = new Date()

    await db.update(pointDeVente).set(updates).where(eq(pointDeVente.id, id))

    // Traçabilité
    try {
      await db.insert(adminAction).values({
        id: crypto.randomUUID(),
        adminId: admin.id,
        targetType: "point",
        targetId: id,
        action: "update",
        details: JSON.stringify({
          name: updates.name,
          district: updates.district,
          isActive: updates.isActive,
        }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // ignore
    }

    // On renvoie le dépôt complet : le client peut mettre à jour son état
    // sans refaire un GET supplémentaire après la mutation.
    const [updated] = await db
      .select(pointColumns)
      .from(pointDeVente)
      .leftJoin(user, eq(pointDeVente.vendorId, user.id))
      .where(eq(pointDeVente.id, id))
      .limit(1)

    return NextResponse.json({
      ok: true,
      message: "Point de vente mis à jour avec succès",
      point: updated ?? {
        id,
        name: existing.name,
        vendorId: existing.vendorId,
      },
    })
  } catch (err) {
    console.error("[admin/points-de-vente/[id] PATCH] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la modification du point de vente" },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/admin/points-de-vente/[id]
 * Supprime un point de vente (dépôt) par un administrateur.
 *
 * Règles de sécurité :
 * - L'admin doit avoir le module 'vendeurs'.
 * - Toutes les données associées sont supprimées : disponibilités, tarifs,
 *   bouteilles, ratings, avis et réservations liées à ce point de vente.
 * - Les réservations en cours (confirmed, pending) bloquent la suppression.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json(
        { error: "Non autorisé" },
        { status: 403 }
      )
    }
    const admin = staff.user

    const { id } = await params

    // Vérifier que le point existe
    const [existing] = await db
      .select({ id: pointDeVente.id, name: pointDeVente.name })
      .from(pointDeVente)
      .where(eq(pointDeVente.id, id))
      .limit(1)

    if (!existing) {
      return NextResponse.json(
        { error: "Point de vente introuvable" },
        { status: 404 }
      )
    }

    // Vérifier s'il existe des réservations en cours qui bloquent la suppression.
    const activeReservations = await db
      .select({ count: count() })
      .from(reservation)
      .where(
        and(
          eq(reservation.pointId, id),
          inArray(reservation.status, ["confirmed", "pending"])
        )
      )

    const activeReservationCount = Number(activeReservations[0]?.count ?? 0)
    if (activeReservationCount > 0) {
      return NextResponse.json(
        {
          error:
            "Impossible de supprimer ce point de vente : il possède des réservations en cours (confirmées ou en attente). Veuillez d'abord les traiter (retirer ou annuler).",
          hasActiveReservations: true,
          activeReservationCount,
        },
        { status: 409 }
      )
    }

    // Compter les dépendances pour le message de retour
    const [availabilityResult, tarifsCount, bouteillesCount, ratingsCount, reservationsTotal, avisCount] =
      await Promise.all([
        db.select({ count: count() }).from(disponibilite).where(eq(disponibilite.pointId, id)),
        db.select({ count: count() }).from(pointDeVenteTarif).where(eq(pointDeVenteTarif.pointDeVenteId, id)),
        db.select({ count: count() }).from(pointDeVenteBouteille).where(eq(pointDeVenteBouteille.pointDeVenteId, id)),
        db.select({ count: count() }).from(pointDeVenteRating).where(eq(pointDeVenteRating.pointId, id)),
        db.select({ count: count() }).from(reservation).where(eq(reservation.pointId, id)),
        db
          .select({ count: count() })
          .from(avis)
          .innerJoin(reservation, eq(avis.reservationId, reservation.id))
          .where(eq(reservation.pointId, id)),
      ])

    const availabilityCount = Number(availabilityResult[0]?.count ?? 0)
    const tarifsCountNum = Number(tarifsCount[0]?.count ?? 0)
    const bouteillesCountNum = Number(bouteillesCount[0]?.count ?? 0)
    const ratingsCountNum = Number(ratingsCount[0]?.count ?? 0)
    const reservationsTotalNum = Number(reservationsTotal[0]?.count ?? 0)
    const avisCountNum = Number(avisCount[0]?.count ?? 0)

    // Supprimer toutes les données associées dans l'ordre (respect des clés étrangères).
    // 1. Disponibilités
    if (availabilityCount > 0) {
      await db.delete(disponibilite).where(eq(disponibilite.pointId, id))
    }

    // 2. Tarifs des services
    if (tarifsCountNum > 0) {
      await db.delete(pointDeVenteTarif).where(eq(pointDeVenteTarif.pointDeVenteId, id))
    }

    // 3. Bouteilles (inventaire)
    if (bouteillesCountNum > 0) {
      await db.delete(pointDeVenteBouteille).where(eq(pointDeVenteBouteille.pointDeVenteId, id))
    }

    // 4. Ratings du point de vente
    if (ratingsCountNum > 0) {
      await db.delete(pointDeVenteRating).where(eq(pointDeVenteRating.pointId, id))
    }

    // 5. Avis liés aux réservations de ce point de vente.
    if (avisCountNum > 0) {
      const avisIds = await db
        .select({ id: avis.id })
        .from(avis)
        .innerJoin(reservation, eq(avis.reservationId, reservation.id))
        .where(eq(reservation.pointId, id))

      if (avisIds.length > 0) {
        await db.delete(avis).where(inArray(avis.id, avisIds.map((a) => a.id)))
      }
    }

    // 6. Réservations liées à ce point de vente.
    if (reservationsTotalNum > 0) {
      await db.delete(reservation).where(eq(reservation.pointId, id))
    }

    // 7. Supprimer le point de vente principal.
    await db.delete(pointDeVente).where(eq(pointDeVente.id, id))

    // Traçabilité
    try {
      await db.insert(adminAction).values({
        id: crypto.randomUUID(),
        adminId: admin.id,
        targetType: "point",
        targetId: id,
        action: "delete",
        details: JSON.stringify({
          name: existing.name,
        }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // ignore
    }

    return NextResponse.json({
      success: true,
      message: "Point de vente et toutes ses données associées supprimés avec succès",
      deleted: {
        point: true,
        disponibilites: availabilityCount,
        tarifs: tarifsCountNum,
        bouteilles: bouteillesCountNum,
        ratings: ratingsCountNum,
        avis: avisCountNum,
        reservations: reservationsTotalNum,
      },
    })
  } catch (err) {
    console.error("[admin/points-de-vente/[id] DELETE] error:", err)

    const isDev = process.env.NODE_ENV !== "production"

    let errorMessage = "Erreur lors de la suppression du point de vente"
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
              "Ce point de vente ne peut pas être supprimé : il est référencé par d'autres données."
            break
          case "23505":
            errorMessage = "Conflit de données lors de la suppression."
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