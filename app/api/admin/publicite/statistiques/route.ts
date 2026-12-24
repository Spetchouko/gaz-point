import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { adCampaign, publiciteEvent } from "@/db/schema"
import { and, count, desc, eq, gte, lte } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { getSlotInfo } from "@/lib/publicite-config"

/**
 * GET /api/admin/publicite/statistiques?range=7d|30d|90d
 * Statistiques publicitaires réelles (impressions, clics, CTR) par campagne
 * et par emplacement, filtrées sur une fenêtre temporelle.
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const range = searchParams.get("range") ?? "30d"
    const days = range === "7d" ? 7 : range === "90d" ? 90 : 30

    const now = new Date()
    const fromDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
    const inRange = and(
      gte(publiciteEvent.createdAt, fromDate),
      lte(publiciteEvent.createdAt, now)
    )

    const [impressionRows, clickRows, campaigns, slotRows] = await Promise.all([
      db
        .select({ publiciteId: publiciteEvent.publiciteId, count: count() })
        .from(publiciteEvent)
        .where(and(eq(publiciteEvent.eventType, "impression"), inRange))
        .groupBy(publiciteEvent.publiciteId),
      db
        .select({ publiciteId: publiciteEvent.publiciteId, count: count() })
        .from(publiciteEvent)
        .where(and(eq(publiciteEvent.eventType, "click"), inRange))
        .groupBy(publiciteEvent.publiciteId),
      db
        .select({
          id: adCampaign.id,
          image: adCampaign.image,
          mediaType: adCampaign.mediaType,
          linkUrl: adCampaign.linkUrl,
          slotIds: adCampaign.slotIds,
          startAt: adCampaign.startAt,
          endAt: adCampaign.endAt,
          status: adCampaign.status,
          createdAt: adCampaign.createdAt,
          updatedAt: adCampaign.updatedAt,
        })
        .from(adCampaign)
        .orderBy(desc(adCampaign.createdAt)),
      db
        .select({
          slot: publiciteEvent.slot,
          eventType: publiciteEvent.eventType,
          count: count(),
        })
        .from(publiciteEvent)
        .where(inRange)
        .groupBy(publiciteEvent.slot, publiciteEvent.eventType),
    ])

    const impressionMap = new Map(
      impressionRows.map((row) => [row.publiciteId, Number(row.count)])
    )
    const clickMap = new Map(
      clickRows.map((row) => [row.publiciteId, Number(row.count)])
    )

    const stats = campaigns.map((campaign) => {
      const impressions = impressionMap.get(campaign.id) ?? 0
      const clicks = clickMap.get(campaign.id) ?? 0
      return {
        ...campaign,
        impressions,
        clicks,
        ctr: impressions > 0 ? Math.round((clicks / impressions) * 10000) / 100 : 0,
      }
    })

    const totalImpressions = stats.reduce((sum, item) => sum + item.impressions, 0)
    const totalClicks = stats.reduce((sum, item) => sum + item.clicks, 0)

    const slotMap = new Map<string, { impressions: number; clicks: number }>()
    for (const row of slotRows) {
      const key = row.slot ?? "inconnu"
      const entry = slotMap.get(key) ?? { impressions: 0, clicks: 0 }
      if (row.eventType === "impression") entry.impressions = Number(row.count)
      if (row.eventType === "click") entry.clicks = Number(row.count)
      slotMap.set(key, entry)
    }

    const bySlot = Array.from(slotMap.entries())
      .map(([slotId, value]) => ({
        slotId,
        label: getSlotInfo(slotId).label,
        impressions: value.impressions,
        clicks: value.clicks,
        ctr:
          value.impressions > 0
            ? Math.round((value.clicks / value.impressions) * 10000) / 100
            : 0,
      }))
      .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks)

    return NextResponse.json({
      range,
      from: fromDate.toISOString(),
      to: now.toISOString(),
      totals: {
        impressions: totalImpressions,
        clicks: totalClicks,
        ctr:
          totalImpressions > 0
            ? Math.round((totalClicks / totalImpressions) * 10000) / 100
            : 0,
        campaigns: stats.length,
      },
      campaigns: stats,
      bySlot,
    })
  } catch (error) {
    console.error("[admin/publicite/statistiques] error:", error)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des statistiques publicitaires" },
      { status: 500 }
    )
  }
}
