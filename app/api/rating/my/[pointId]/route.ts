import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { pointDeVenteRating } from "@/db/schema"
import { eq, and } from "drizzle-orm"
import { getCurrentUser } from "@/lib/session"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ pointId: string }> }
) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }

    const { pointId } = await params

    const [rating] = await db
      .select({
        id: pointDeVenteRating.id,
        rating: pointDeVenteRating.rating,
        createdAt: pointDeVenteRating.createdAt,
        updatedAt: pointDeVenteRating.updatedAt,
      })
      .from(pointDeVenteRating)
      .where(and(eq(pointDeVenteRating.userId, currentUser.id), eq(pointDeVenteRating.pointId, pointId)))
      .limit(1)

    return NextResponse.json({
      ok: true,
      rating: rating ? { ...rating, rating: rating.rating } : null,
    })
  } catch (err) {
    console.error("[rating/my] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de la récupération de l'évaluation"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}