import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { pointDeVenteRating, pointDeVente, reservation } from "@/db/schema"
import { eq, and, sql } from "drizzle-orm"
import { getCurrentUser } from "@/lib/session"
import { randomUUID } from "node:crypto"

export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }

    const body = (await req.json().catch(() => null)) as {
      pointId?: string
      reservationId?: string
      rating?: number
    } | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const pointId = body.pointId?.trim()
    const reservationId = body.reservationId?.trim()
    const rating = body.rating

    if (!pointId || !reservationId || !rating) {
      return NextResponse.json(
        { error: "Paramètres manquants" },
        { status: 400 }
      )
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: "La note doit être un entier entre 1 et 5" },
        { status: 400 }
      )
    }

    // Vérifier que la réservation existe, appartient à l'utilisateur, et est terminée
    const [res] = await db
      .select({
        id: reservation.id,
        userId: reservation.userId,
        pointId: reservation.pointId,
        status: reservation.status,
      })
      .from(reservation)
      .where(and(eq(reservation.id, reservationId), eq(reservation.userId, currentUser.id)))
      .limit(1)

    if (!res) {
      return NextResponse.json(
        { error: "Réservation introuvable" },
        { status: 404 }
      )
    }

    if (res.pointId !== pointId) {
      return NextResponse.json(
        { error: "La réservation ne correspond pas à ce point de vente" },
        { status: 400 }
      )
    }

    if (res.status !== "collected") {
      return NextResponse.json(
        { error: "Vous ne pouvez évaluer qu'une réservation terminée" },
        { status: 400 }
      )
    }

    // Vérifier s'il existe déjà une évaluation pour ce client et ce point de vente
    const [existingRating] = await db
      .select({ id: pointDeVenteRating.id })
      .from(pointDeVenteRating)
      .where(and(eq(pointDeVenteRating.userId, currentUser.id), eq(pointDeVenteRating.pointId, pointId)))
      .limit(1)

    if (existingRating) {
      // Mettre à jour l'évaluation existante
      await db
        .update(pointDeVenteRating)
        .set({ rating, updatedAt: new Date() })
        .where(eq(pointDeVenteRating.id, existingRating.id))
    } else {
      // Créer une nouvelle évaluation
      await db.insert(pointDeVenteRating).values({
        id: randomUUID(),
        userId: currentUser.id,
        pointId,
        reservationId,
        rating,
      })
    }

    // Recalculer la moyenne et le nombre d'évaluations pour ce point de vente
    const [stats] = await db
      .select({
        avgRating: sql<number>`ROUND(AVG(${pointDeVenteRating.rating}) * 100)::int`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(pointDeVenteRating)
      .where(eq(pointDeVenteRating.pointId, pointId))

    // Déterminer le badge
    let badge: "none" | "evalue" | "recommande" | "excellent" = "none"
    if (stats && stats.count > 0) {
      const avg = (stats.avgRating ?? 0) / 100
      if (avg >= 4.8 && stats.count >= 10) {
        badge = "excellent"
      } else if (avg >= 4.5 && stats.count >= 5) {
        badge = "recommande"
      } else {
        badge = "evalue"
      }
    }

    // Mettre à jour le point de vente
    await db
      .update(pointDeVente)
      .set({
        ratingAverage: stats?.avgRating ?? null,
        ratingCount: stats?.count ?? 0,
        badge,
        updatedAt: new Date(),
      })
      .where(eq(pointDeVente.id, pointId))

    return NextResponse.json({
      ok: true,
      message: "Merci pour votre évaluation !",
      rating: {
        rating,
        average: stats?.avgRating ? stats.avgRating / 100 : 0,
        count: stats?.count ?? 0,
        badge,
      },
    })
  } catch (err) {
    console.error("[rating/create] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de l'enregistrement de l'évaluation"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}