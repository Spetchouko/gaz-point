import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { db } from "@/db"
import { notification } from "@/db/schema"
import { eq, sql } from "drizzle-orm"

/**
 * Compteur léger pour le badge de notifications.
 * Une seule requête groupée sur Neon, contre cinq queries pour le GET complet
 * de /api/notifications (total, liste, 3 compteurs globaux).
 */
export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers })

  if (!session?.user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  }

  try {
    const [row] = await db
      .select({
        unreadCount: sql<number>`count(*) filter (where ${notification.read} = false and ${notification.archived} = false)::int`,
      })
      .from(notification)
      .where(eq(notification.userId, session.user.id))

    return NextResponse.json(
      { unreadCount: Number(row?.unreadCount ?? 0) },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (error) {
    console.error("[GET /api/notifications/unread] Error:", error)
    return NextResponse.json({ error: "Erreur lors du comptage" }, { status: 500 })
  }
}
