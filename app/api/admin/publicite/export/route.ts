import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { adCampaign, adSlot, publiciteEvent } from "@/db/schema"
import { requireModuleApi } from "@/lib/session"
import { and, count, desc, eq, gte, isNotNull, lte, ne } from "drizzle-orm"

export const dynamic = "force-dynamic"

function escapeCsv(value: unknown): string {
  if (value === null || value === undefined) return ""
  const str = String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/** GET /api/admin/publicite/export?type=campaigns|slots|stats|media */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const type = searchParams.get("type") ?? "campaigns"

    let csv: string
    let filename: string
    const contentType = "text/csv; charset=utf-8"

    if (type === "campaigns") {
      filename = "campagnes-publicitaires.csv"
      const campaigns = await db
        .select({
          id: adCampaign.id,
          image: adCampaign.image,
          mediaType: adCampaign.mediaType,
          linkUrl: adCampaign.linkUrl,
          slotIds: adCampaign.slotIds,
          status: adCampaign.status,
          priority: adCampaign.priority,
          displayOrder: adCampaign.displayOrder,
          startAt: adCampaign.startAt,
          endAt: adCampaign.endAt,
          createdAt: adCampaign.createdAt,
          updatedAt: adCampaign.updatedAt,
        })
        .from(adCampaign)
        .orderBy(desc(adCampaign.createdAt))

      const header =
        "id,image,mediaType,linkUrl,slotIds,status,priority,displayOrder,startAt,endAt,createdAt,updatedAt\n"
      csv =
        header +
        campaigns
          .map((c) => {
            const slotIds = Array.isArray(c.slotIds) ? c.slotIds.join(";") : ""
            return [
              escapeCsv(c.id),
              escapeCsv(c.image),
              escapeCsv(c.mediaType),
              escapeCsv(c.linkUrl),
              escapeCsv(slotIds),
              escapeCsv(c.status),
              escapeCsv(c.priority),
              escapeCsv(c.displayOrder),
              escapeCsv(c.startAt?.toISOString() ?? ""),
              escapeCsv(c.endAt?.toISOString() ?? ""),
              escapeCsv(c.createdAt?.toISOString() ?? ""),
              escapeCsv(c.updatedAt?.toISOString() ?? ""),
            ].join(",")
          })
          .join("\n")
    } else if (type === "slots") {
      filename = "emplacements-publicitaires.csv"
      const slots = await db
        .select({
          id: adSlot.id,
          label: adSlot.label,
          description: adSlot.description,
          formatConfig: adSlot.formatConfig,
          isActive: adSlot.isActive,
          createdAt: adSlot.createdAt,
          updatedAt: adSlot.updatedAt,
        })
        .from(adSlot)
        .orderBy(adSlot.createdAt)

      const header =
        "id,label,description,formatConfig,isActive,createdAt,updatedAt\n"
      csv =
        header +
        slots
          .map((s) => {
            const fc = s.formatConfig ? JSON.stringify(s.formatConfig) : ""
            return [
              escapeCsv(s.id),
              escapeCsv(s.label),
              escapeCsv(s.description),
              escapeCsv(fc),
              escapeCsv(s.isActive),
              escapeCsv(s.createdAt?.toISOString() ?? ""),
              escapeCsv(s.updatedAt?.toISOString() ?? ""),
            ].join(",")
          })
          .join("\n")
    } else if (type === "stats") {
      filename = "statistiques-publicitaires.csv"
      const now = new Date()
      const fromDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
      const inRange = and(
        gte(publiciteEvent.createdAt, fromDate),
        lte(publiciteEvent.createdAt, now)
      )

      const [impressionRows, clickRows, campaigns] =
        await Promise.all([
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
              status: adCampaign.status,
              slotIds: adCampaign.slotIds,
              createdAt: adCampaign.createdAt,
            })
            .from(adCampaign),
        ])

      const impressionMap = new Map(
        impressionRows.map((row) => [row.publiciteId, Number(row.count)])
      )
      const clickMap = new Map(
        clickRows.map((row) => [row.publiciteId, Number(row.count)])
      )

      const header =
        "id,image,status,slotIds,createdAt,impressions,clicks,ctr\n"
      csv =
        header +
        campaigns
          .map((c) => {
            const impressions = impressionMap.get(c.id) ?? 0
            const clicks = clickMap.get(c.id) ?? 0
            const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0
            const slotIds = Array.isArray(c.slotIds) ? c.slotIds.join(";") : ""
            return [
              escapeCsv(c.id),
              escapeCsv(c.image),
              escapeCsv(c.status),
              escapeCsv(slotIds),
              escapeCsv(c.createdAt?.toISOString() ?? ""),
              impressions,
              clicks,
              ctr.toFixed(2),
            ].join(",")
          })
          .join("\n")
    } else if (type === "media") {
      filename = "medias-publicitaires.csv"
      const campaigns = await db
        .select({
          id: adCampaign.id,
          image: adCampaign.image,
          mediaType: adCampaign.mediaType,
          slotIds: adCampaign.slotIds,
        })
        .from(adCampaign)
        .where(and(isNotNull(adCampaign.image), ne(adCampaign.image, "")))

      const map = new Map<string, { kind: string; campaigns: number; slots: string[] }>()
      for (const campaign of campaigns) {
        if (!campaign.image) continue
        const entry = map.get(campaign.image) ?? {
          kind: campaign.mediaType === "video" ? "video" : "image",
          campaigns: 0,
          slots: [] as string[],
        }
        entry.campaigns += 1
        for (const slotId of campaign.slotIds ?? []) {
          if (!entry.slots.includes(slotId)) entry.slots.push(slotId)
        }
        map.set(campaign.image, entry)
      }

      const header = "url,kind,campaigns,slots\n"
      csv =
        header +
        Array.from(map.entries())
          .map(([url, data]) => {
            return [
              escapeCsv(url),
              escapeCsv(data.kind),
              data.campaigns,
              escapeCsv(data.slots.join(";")),
            ].join(",")
          })
          .join("\n")
    } else {
      return NextResponse.json({ error: "Type d'export invalide" }, { status: 400 })
    }

    return new NextResponse(csv, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    })
  } catch (err) {
    console.error("[admin/publicite/export] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de l'exportation des données" },
      { status: 500 }
    )
  }
}
