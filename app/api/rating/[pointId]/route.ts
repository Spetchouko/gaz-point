import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { pointDeVenteRating, pointDeVente } from "@/db/schema"
import { eq, desc } from "drizzle-orm"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ pointId: string }> }
) {
  try {
    const { pointId } = await params

    // Récupérer les infos du point de vente (moyenne, count, badge)
    const [point] = await db
      .select({
        id: pointDeVente.id,
        name: pointDeVente.name,
        ratingAverage: pointDeVente.ratingAverage,
        ratingCount: pointDeVente.ratingCount,
        badge: pointDeVente.badge,
      })
      .from(pointDeVente)
      .where(eq(pointDeVente.id, pointId))
      .limit(1)

    if (!point) {
      return NextResponse.json(
        { error: "Point de vente introuvable" },
        { status: 404 }
      )
    }

    // Récupérer les évaluations récentes (pour affichage si besoin)
    const ratings = await db
      .select({
        id: pointDeVenteRating.id,
        rating: pointDeVenteRating.rating,
        createdAt: pointDeVenteRating.createdAt,
        userId: pointDeVenteRating.userId,
      })
      .from(pointDeVenteRating)
      .where(eq(pointDeVenteRating.pointId, pointId))
      .orderBy(desc(pointDeVenteRating.createdAt))
      .limit(50)

    return NextResponse.json({
      ok: true,
      point: {
        id: point.id,
        name: point.name,
        ratingAverage: point.ratingAverage ? point.ratingAverage / 100 : null,
        ratingCount: point.ratingCount ?? 0,
        badge: point.badge,
      },
      ratings: ratings.map((r) => ({
        id: r.id,
        rating: r.rating,
        createdAt: r.createdAt,
      })),
    })
  } catch (err) {
    console.error("[rating/get] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de la récupération des évaluations"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}