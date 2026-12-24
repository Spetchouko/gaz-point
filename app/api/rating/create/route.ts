import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { pointDeVenteRating, pointDeVente, reservation, avis } from "@/db/schema"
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
      type?: "vendor" | "client"
    } | null

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
    }

    const pointId = body.pointId?.trim()
    const reservationId = body.reservationId?.trim()
    const rating = body.rating
    const type = body.type ?? "vendor"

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

    // --- Direction VENDOR (client note le point de vente) ---
    if (type === "vendor") {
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

      // Vérifier s'il existe déjà une évaluation pour CE client et CETTE réservation
      const [existingRating] = await db
        .select({ id: pointDeVenteRating.id, rating: pointDeVenteRating.rating })
        .from(pointDeVenteRating)
        .where(and(eq(pointDeVenteRating.userId, currentUser.id), eq(pointDeVenteRating.reservationId, reservationId)))
        .limit(1)

      if (existingRating) {
        // Bloquer : une seule évaluation par réservation
        return NextResponse.json(
          { 
            error: "Vous avez déjà évalué ce point de vente pour cette réservation. Vous ne pouvez pas envoyer une deuxième évaluation.",
            existingRating: existingRating.rating
          },
          { status: 409 }
        )
      }

      // Créer une nouvelle évaluation
      await db.insert(pointDeVenteRating).values({
        id: randomUUID(),
        userId: currentUser.id,
        pointId,
        reservationId,
        rating,
      })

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
    }

    // --- Direction CLIENT (vendeur note le client) ---
    if (type === "client") {
      // Vérifier que la réservation existe et est collectée
      const [res] = await db
        .select({
          id: reservation.id,
          userId: reservation.userId,
          pointId: reservation.pointId,
          status: reservation.status,
          vendorId: reservation.vendorId,
        })
        .from(reservation)
        .where(eq(reservation.id, reservationId))
        .limit(1)

      if (!res) {
        return NextResponse.json(
          { error: "Réservation introuvable" },
          { status: 404 }
        )
      }

      if (res.status !== "collected") {
        return NextResponse.json(
          { error: "Vous ne pouvez noter le client que après collecte" },
          { status: 400 }
        )
      }

      // Vérifier qu'il s'agit bien de la réservation du vendeur connecté
      if (res.vendorId !== currentUser.id) {
        return NextResponse.json(
          { error: "Vous ne pouvez noter que vos propres réservations" },
          { status: 403 }
        )
      }

      // Vérifier s'il existe déjà une évaluation pour CE vendeur et CETTE réservation
      const [existingAvis] = await db
        .select({ id: avis.id, rating: avis.rating })
        .from(avis)
        .where(and(eq(avis.userId, currentUser.id), eq(avis.reservationId, reservationId)))
        .limit(1)

      if (existingAvis) {
        // Bloquer : une seule évaluation par réservation
        return NextResponse.json(
          { 
            error: "Vous avez déjà évalué ce client pour ce service. Vous ne pouvez pas le noter deux fois pour une même réservation.",
            existingRating: existingAvis.rating
          },
          { status: 409 }
        )
      }

      // Créer l'avis (status = pending par défaut, modéré plus tard)
      const [created] = await db
        .insert(avis)
        .values({
          id: randomUUID(),
          userId: currentUser.id,
          authorName: currentUser.name,
          authorRole: "vendor",
          authorImage: currentUser.image ?? null,
          city: null,
          quote: "",
          rating,
          status: "pending",
          reservationId,
        })
        .returning()

      return NextResponse.json({
        ok: true,
        message: "Merci pour votre évaluation !",
        avis: {
          id: created.id,
          rating: created.rating,
          quote: created.quote,
          status: created.status,
          type: "vendor",
        },
      })
    }

    return NextResponse.json({ error: "Direction inconnue" }, { status: 400 })
  } catch (err) {
    console.error("[rating/create] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de l'enregistrement de l'évaluation"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}