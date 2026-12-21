import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { adCampaign } from "@/db/schema"
import { and, eq, isNotNull, lt, lte, or } from "drizzle-orm"
import { invalidatePubliciteCache } from "@/lib/publicite"

/**
 * Tâche planifiée (cron protégé par CRON_SECRET) :
 * - active les campagnes programmées dont la date de début est atteinte ;
 * - expire les campagnes actives ou programmées dont la date de fin est passée.
 * Les campagnes suspendues ne sont jamais réactivées automatiquement.
 */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  if (req.headers.get("authorization") === `Bearer ${secret}`) return true
  return req.nextUrl.searchParams.get("secret") === secret
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ ok: false, message: "Non autorisé" }, { status: 401 })
  }

  try {
    const now = new Date()

    const [activated, expired] = await Promise.all([
      db
        .update(adCampaign)
        .set({ status: "active", updatedAt: now })
        .where(
          and(
            eq(adCampaign.status, "scheduled"),
            isNotNull(adCampaign.startAt),
            lte(adCampaign.startAt, now)
          )
        )
        .returning({ id: adCampaign.id, slotIds: adCampaign.slotIds }),
      db
        .update(adCampaign)
        .set({ status: "expired", updatedAt: now })
        .where(
          and(
            or(
              eq(adCampaign.status, "active"),
              eq(adCampaign.status, "scheduled")
            ),
            isNotNull(adCampaign.endAt),
            lt(adCampaign.endAt, now)
          )
        )
        .returning({ id: adCampaign.id, slotIds: adCampaign.slotIds }),
    ])

    if (activated.length > 0 || expired.length > 0) {
      await invalidatePubliciteCache()
    }

    return NextResponse.json({
      ok: true,
      activated: activated.length,
      expired: expired.length,
      activatedIds: activated.map((c) => c.id),
      expiredIds: expired.map((c) => c.id),
      message: `${activated.length} activée(s), ${expired.length} expirée(s)`,
    })
  } catch (error) {
    console.error("[marketing/schedule] error:", error)
    return NextResponse.json(
      { ok: false, message: "Erreur lors du traitement du scheduling" },
      { status: 500 }
    )
  }
}
