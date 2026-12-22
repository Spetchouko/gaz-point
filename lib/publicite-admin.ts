import "server-only"
import { and, count, desc, eq, gte, lte } from "drizzle-orm"
import { db } from "@/db"
import { adCampaign, adSlot, publiciteEvent } from "@/db/schema"
import {
  AD_CAMPAIGN_STATUSES,
  AD_SLOTS,
  computeCampaignStatus,
  type AdCampaignStatus,
  type AdMediaType,
} from "@/lib/publicite-config"

export type AdminCampaign = {
  id: string
  image: string | null
  mediaType: AdMediaType
  linkUrl: string | null
  slotIds: string[]
  status: AdCampaignStatus
  mode: string
  priority: number
  displayOrder: number
  startAt: Date | null
  endAt: Date | null
  createdAt: Date
  updatedAt: Date
  impressions: number
  clicks: number
  ctr: number
}

export type AdminSlotAggregate = {
  slotId: string
  label: string
  short: string
  description: string
  totalCampaigns: number
  activeCampaigns: number
  scheduledCampaigns: number
  suspendedCampaigns: number
  expiredCampaigns: number
  draftCampaigns: number
}

function normalizeStatus(value: string): AdCampaignStatus {
  return (AD_CAMPAIGN_STATUSES as readonly string[]).includes(value)
    ? (value as AdCampaignStatus)
    : "draft"
}

function ctrPercent(impressions: number, clicks: number): number {
  if (impressions <= 0) return 0
  return Math.round((clicks / impressions) * 10000) / 100
}

/** Toutes les campagnes (tous statuts) avec impressions/clics cumulés. */
export async function getAdminCampaigns(): Promise<AdminCampaign[]> {
  try {
    const [campaignRows, eventRows] = await Promise.all([
      db
        .select({
          id: adCampaign.id,
          image: adCampaign.image,
          mediaType: adCampaign.mediaType,
          linkUrl: adCampaign.linkUrl,
          slotIds: adCampaign.slotIds,
          status: adCampaign.status,
          mode: adCampaign.mode,
          priority: adCampaign.priority,
          displayOrder: adCampaign.displayOrder,
          startAt: adCampaign.startAt,
          endAt: adCampaign.endAt,
          createdAt: adCampaign.createdAt,
          updatedAt: adCampaign.updatedAt,
        })
        .from(adCampaign)
        .orderBy(desc(adCampaign.createdAt)),
      db
        .select({
          publiciteId: publiciteEvent.publiciteId,
          eventType: publiciteEvent.eventType,
          total: count(),
        })
        .from(publiciteEvent)
        .groupBy(publiciteEvent.publiciteId, publiciteEvent.eventType),
    ])

    const impressions = new Map<string, number>()
    const clicks = new Map<string, number>()
    for (const row of eventRows) {
      const value = Number(row.total)
      if (row.eventType === "impression") impressions.set(row.publiciteId, value)
      else if (row.eventType === "click") clicks.set(row.publiciteId, value)
    }

    return campaignRows.map((row) => {
    const imp = impressions.get(row.id) ?? 0
    const clk = clicks.get(row.id) ?? 0
    const normalized = normalizeStatus(row.status)
    // Mettre à jour le statut affiché si les dates sont dépassées / à venir,
    // sans modifier les campagnes suspendues ou brouillons.
    const effectiveStatus =
      normalized === "suspended" || normalized === "draft"
        ? normalized
        : computeCampaignStatus(row.startAt, row.endAt)
    return {
      id: row.id,
      image: row.image,
      mediaType: (row.mediaType === "video" ? "video" : "image") as AdMediaType,
      linkUrl: row.linkUrl,
      slotIds: Array.isArray(row.slotIds) ? row.slotIds : [],
      status: effectiveStatus,
      mode: row.mode,
      priority: row.priority ?? 0,
      displayOrder: row.displayOrder ?? 0,
      startAt: row.startAt,
      endAt: row.endAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      impressions: imp,
      clicks: clk,
      ctr: ctrPercent(imp, clk),
    }
  })
  } catch (error) {
    const cause = (error as Error & { cause?: unknown })?.cause
    console.error(
      "[publicite-admin] getAdminCampaigns error:",
      cause instanceof Error ? cause.message : error instanceof Error ? error.message : String(error)
    )
    throw error
  }
}

export type AdminCampaignEditorData = {
  id: string
  image: string | null
  mediaType: AdMediaType
  slotIds: string[]
  linkUrl: string | null
  startAt: Date | null
  endAt: Date | null
  status: AdCampaignStatus
}

/** Campagne unique pour l'écran d'édition (avec statut effectif). */
export async function getAdminCampaignById(
  id: string
): Promise<AdminCampaignEditorData | null> {
  try {
    const [row] = await db
      .select({
        id: adCampaign.id,
        image: adCampaign.image,
        mediaType: adCampaign.mediaType,
        slotIds: adCampaign.slotIds,
        linkUrl: adCampaign.linkUrl,
        startAt: adCampaign.startAt,
        endAt: adCampaign.endAt,
        status: adCampaign.status,
      })
      .from(adCampaign)
      .where(eq(adCampaign.id, id))
      .limit(1)

    if (!row) return null
    const normalized = normalizeStatus(row.status)
    return {
      id: row.id,
      image: row.image,
      mediaType: (row.mediaType === "video" ? "video" : "image") as AdMediaType,
      slotIds: Array.isArray(row.slotIds) ? row.slotIds : [],
      linkUrl: row.linkUrl,
      startAt: row.startAt,
      endAt: row.endAt,
      status:
        normalized === "draft" || normalized === "suspended"
          ? normalized
          : computeCampaignStatus(row.startAt, row.endAt),
    }
  } catch (error) {
    const cause = (error as Error & { cause?: unknown })?.cause
    console.error(
      "[publicite-admin] getAdminCampaignById error:",
      cause instanceof Error ? cause.message : error instanceof Error ? error.message : String(error)
    )
    throw error
  }
}

/** Agrégat par emplacement (registre central + campagnes réelles). */
export function aggregateSlots(campaigns: AdminCampaign[]): AdminSlotAggregate[] {
  return AD_SLOTS.map((slot) => {
    const targeting = campaigns.filter((campaign) =>
      campaign.slotIds.includes(slot.id)
    )
    return {
      slotId: slot.id,
      label: slot.label,
      short: slot.short,
      description: slot.description,
      totalCampaigns: targeting.length,
      activeCampaigns: targeting.filter((c) => c.status === "active").length,
      scheduledCampaigns: targeting.filter((c) => c.status === "scheduled").length,
      suspendedCampaigns: targeting.filter((c) => c.status === "suspended").length,
      expiredCampaigns: targeting.filter((c) => c.status === "expired").length,
      draftCampaigns: targeting.filter((c) => c.status === "draft").length,
    }
  })
}

export type AdminStatsResult = {
  range: "7d" | "30d" | "90d"
  days: number
  from: Date
  to: Date
  totals: {
    campaigns: number
    active: number
    scheduled: number
    suspended: number
    expired: number
    draft: number
    impressions: number
    clicks: number
    ctr: number
  }
  campaigns: AdminCampaign[]
  bySlot: Array<{
    slotId: string
    label: string
    impressions: number
    clicks: number
    ctr: number
  }>
}

/** Statistiques par campagne et par emplacement sur une fenêtre temporelle. */
export async function getAdminStats(rangeParam: string): Promise<AdminStatsResult> {
  const range = rangeParam === "7d" ? "7d" : rangeParam === "90d" ? "90d" : "30d"
  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30
  const to = new Date()
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000)

  const inRange = and(
    gte(publiciteEvent.createdAt, from),
    lte(publiciteEvent.createdAt, to)
  )

  try {
    const [campaignRows, perCampaignRows, perSlotRows] = await Promise.all([
      db
        .select({
          id: adCampaign.id,
          image: adCampaign.image,
          mediaType: adCampaign.mediaType,
          linkUrl: adCampaign.linkUrl,
          slotIds: adCampaign.slotIds,
          status: adCampaign.status,
          mode: adCampaign.mode,
          priority: adCampaign.priority,
          displayOrder: adCampaign.displayOrder,
          startAt: adCampaign.startAt,
          endAt: adCampaign.endAt,
          createdAt: adCampaign.createdAt,
          updatedAt: adCampaign.updatedAt,
        })
        .from(adCampaign)
        .orderBy(desc(adCampaign.createdAt)),
      db
        .select({
          publiciteId: publiciteEvent.publiciteId,
          eventType: publiciteEvent.eventType,
          total: count(),
        })
        .from(publiciteEvent)
        .where(inRange)
        .groupBy(publiciteEvent.publiciteId, publiciteEvent.eventType),
      db
        .select({
          slot: publiciteEvent.slot,
          eventType: publiciteEvent.eventType,
          total: count(),
        })
        .from(publiciteEvent)
        .where(inRange)
        .groupBy(publiciteEvent.slot, publiciteEvent.eventType),
    ])

    const impressions = new Map<string, number>()
    const clicks = new Map<string, number>()
    for (const row of perCampaignRows) {
      const value = Number(row.total)
      if (row.eventType === "impression") impressions.set(row.publiciteId, value)
      else if (row.eventType === "click") clicks.set(row.publiciteId, value)
    }

    const campaigns: AdminCampaign[] = campaignRows.map((row) => {
    const imp = impressions.get(row.id) ?? 0
    const clk = clicks.get(row.id) ?? 0
    const normalized = normalizeStatus(row.status)
    const effectiveStatus =
      normalized === "suspended" || normalized === "draft"
        ? normalized
        : computeCampaignStatus(row.startAt, row.endAt)
    return {
      id: row.id,
      image: row.image,
      mediaType: (row.mediaType === "video" ? "video" : "image") as AdMediaType,
      linkUrl: row.linkUrl,
      slotIds: Array.isArray(row.slotIds) ? row.slotIds : [],
      status: effectiveStatus,
      mode: row.mode,
      priority: row.priority ?? 0,
      displayOrder: row.displayOrder ?? 0,
      startAt: row.startAt,
      endAt: row.endAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      impressions: imp,
      clicks: clk,
      ctr: ctrPercent(imp, clk),
    }
  })

    const slotEvents = new Map<string, { impressions: number; clicks: number }>()
    for (const row of perSlotRows) {
      const key = row.slot ?? "inconnu"
      const entry = slotEvents.get(key) ?? { impressions: 0, clicks: 0 }
      const value = Number(row.total)
      if (row.eventType === "impression") entry.impressions += value
      else if (row.eventType === "click") entry.clicks += value
      slotEvents.set(key, entry)
    }

    const totalImpressions = campaigns.reduce((sum, c) => sum + c.impressions, 0)
    const totalClicks = campaigns.reduce((sum, c) => sum + c.clicks, 0)

    return {
      range,
      days,
      from,
      to,
      totals: {
        campaigns: campaigns.length,
        active: campaigns.filter((c) => c.status === "active").length,
        scheduled: campaigns.filter((c) => c.status === "scheduled").length,
        suspended: campaigns.filter((c) => c.status === "suspended").length,
        expired: campaigns.filter((c) => c.status === "expired").length,
        draft: campaigns.filter((c) => c.status === "draft").length,
        impressions: totalImpressions,
        clicks: totalClicks,
        ctr: ctrPercent(totalImpressions, totalClicks),
      },
      campaigns,
      bySlot: AD_SLOTS.map((slot) => {
        const entry = slotEvents.get(slot.id) ?? { impressions: 0, clicks: 0 }
        return {
          slotId: slot.id,
          label: slot.label,
          impressions: entry.impressions,
          clicks: entry.clicks,
          ctr: ctrPercent(entry.impressions, entry.clicks),
        }
      }),
    }
  } catch (error) {
    const cause = (error as Error & { cause?: unknown })?.cause
    console.error(
      "[publicite-admin] getAdminStats error:",
      cause instanceof Error ? cause.message : error instanceof Error ? error.message : String(error)
    )
    throw error
  }
}

/** Compteurs agrégés pour l'onglet Accueil (une seule requête de comptage). */
export type PubliciteSummary = {
  totalCampaigns: number
  activeCampaigns: number
  scheduledCampaigns: number
  suspendedCampaigns: number
  expiredCampaigns: number
  draftCampaigns: number
  totalSlots: number
  activeSlots: number
  totalImpressions: number
  totalClicks: number
  recentCampaigns: Array<{
    id: string
    image: string | null
    mediaType: AdMediaType
    linkUrl: string | null
    slotIds: string[]
    status: AdCampaignStatus
    startAt: Date | null
    endAt: Date | null
    createdAt: Date
  }>
}

/** Résumé agrégé côté serveur : pas de chargement de toutes les campagnes. */
export async function getPubliciteSummary(): Promise<PubliciteSummary> {
  const [totalResult, statusCounts, slotCounts, eventTotals, recent] =
    await Promise.all([
      db.select({ count: count() }).from(adCampaign),
      db
        .select({
          status: adCampaign.status,
          count: count(),
        })
        .from(adCampaign)
        .groupBy(adCampaign.status),
      db
        .select({
          isActive: adSlot.isActive,
          count: count(),
        })
        .from(adSlot)
        .groupBy(adSlot.isActive),
      db
        .select({
          eventType: publiciteEvent.eventType,
          count: count(),
        })
        .from(publiciteEvent)
        .groupBy(publiciteEvent.eventType),
      db
        .select({
          id: adCampaign.id,
          image: adCampaign.image,
          mediaType: adCampaign.mediaType,
          linkUrl: adCampaign.linkUrl,
          slotIds: adCampaign.slotIds,
          status: adCampaign.status,
          startAt: adCampaign.startAt,
          endAt: adCampaign.endAt,
          createdAt: adCampaign.createdAt,
        })
        .from(adCampaign)
        .orderBy(desc(adCampaign.createdAt))
        .limit(5),
    ])

  const total = Number(totalResult[0]?.count ?? 0)
  const counts = new Map<string, number>()
  for (const row of statusCounts) {
    counts.set(row.status, Number(row.count))
  }
  const slotMap = new Map<boolean, number>()
  for (const row of slotCounts) {
    slotMap.set(Boolean(row.isActive), Number(row.count))
  }
  const eventMap = new Map<string, number>()
  for (const row of eventTotals) {
    eventMap.set(row.eventType, Number(row.count))
  }

  return {
    totalCampaigns: total,
    activeCampaigns: counts.get("active") ?? 0,
    scheduledCampaigns: counts.get("scheduled") ?? 0,
    suspendedCampaigns: counts.get("suspended") ?? 0,
    expiredCampaigns: counts.get("expired") ?? 0,
    draftCampaigns: counts.get("draft") ?? 0,
    totalSlots: (slotMap.get(true) ?? 0) + (slotMap.get(false) ?? 0),
    activeSlots: slotMap.get(true) ?? 0,
    totalImpressions: eventMap.get("impression") ?? 0,
    totalClicks: eventMap.get("click") ?? 0,
    recentCampaigns: recent.map((row) => ({
      id: row.id,
      image: row.image,
      mediaType: (row.mediaType === "video" ? "video" : "image") as AdMediaType,
      linkUrl: row.linkUrl,
      slotIds: Array.isArray(row.slotIds) ? row.slotIds : [],
      status: row.status as AdCampaignStatus,
      startAt: row.startAt,
      endAt: row.endAt,
      createdAt: row.createdAt,
    })),
  }
}

/** Données d'un emplacement publicitaire (registre central ad_slot). */
export type PubliciteAdSlot = {
  id: string
  label: string
  description: string | null
  formatConfig: { presentation?: string; ratio?: string; columns?: number } | null
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

/** Liste des emplacements depuis le registre central (ad_slot). */
export async function getAdSlots(): Promise<PubliciteAdSlot[]> {
  const rows = await db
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

  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    description: row.description,
    formatConfig: row.formatConfig as
      | { presentation?: string; ratio?: string; columns?: number }
      | null,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }))
}

/** Données de mise à jour d'un emplacement. */
export type UpdateAdSlotInput = {
  label?: string
  description?: string | null
  formatConfig?: { presentation?: "banner" | "card" | "asymmetric-grid"; ratio?: string; columns?: number }
  isActive?: boolean
}

/** Met à jour un emplacement publicitaire (registre central). */
export async function updateAdSlot(
  id: string,
  input: UpdateAdSlotInput
): Promise<PubliciteAdSlot | null> {
  const nextFormatConfig: { presentation: "banner" | "card" | "asymmetric-grid"; ratio?: "5:1" | "4:3" | "16:9"; columns: number } | undefined = input.formatConfig
    ? {
        presentation: input.formatConfig.presentation ?? "banner",
        ratio:
          input.formatConfig.ratio === "5:1" ||
          input.formatConfig.ratio === "4:3" ||
          input.formatConfig.ratio === "16:9"
            ? input.formatConfig.ratio
            : undefined,
        columns: input.formatConfig.columns ?? 2,
      }
    : undefined

  const [row] = await db
    .update(adSlot)
    .set({
      ...(input.label !== undefined && { label: input.label }),
      ...(input.description !== undefined && { description: input.description }),
      ...(nextFormatConfig !== undefined && {
        formatConfig: nextFormatConfig,
      }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
      updatedAt: new Date(),
    })
    .where(eq(adSlot.id, id))
    .returning({
      id: adSlot.id,
      label: adSlot.label,
      description: adSlot.description,
      formatConfig: adSlot.formatConfig,
      isActive: adSlot.isActive,
      createdAt: adSlot.createdAt,
      updatedAt: adSlot.updatedAt,
    })

  if (!row) return null
  return {
    id: row.id,
    label: row.label,
    description: row.description,
    formatConfig: row.formatConfig as
      | { presentation?: string; ratio?: string; columns?: number }
      | null,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

