/**
 * Accès aux événements de trafic pour le module Statistiques.
 *
 * Deux requêtes bornées suffisent : une pour la période courante, une pour la
 * période précédente. Les sessions sont récupérées à part, uniquement pour les
 * identifiants présents dans la période, afin de distinguer nouveaux et
 * récurrents sans rapatrier tout l'historique.
 *
 * Aucune donnée n'est inventée : une période vide renvoie des tableaux vides.
 */

import { and, asc, gte, inArray, lt, sql } from "drizzle-orm"
import { db } from "@/db"
import { trafficEvent } from "@/db/schema"
import { MAX_STATS_EVENTS, type StatsEvent } from "@/lib/analytics/aggregate"
import type { StatsRange } from "@/lib/analytics/stats"

export type RangeEvents = {
  current: StatsEvent[]
  previous: StatsEvent[]
  firstSeenBySession: Map<string, number>
  truncated: boolean
}

const selectColumns = {
  id: trafficEvent.id,
  eventType: trafficEvent.eventType,
  path: trafficEvent.path,
  referrer: trafficEvent.referrer,
  utmSource: trafficEvent.utmSource,
  utmMedium: trafficEvent.utmMedium,
  utmCampaign: trafficEvent.utmCampaign,
  sessionId: trafficEvent.sessionId,
  userId: trafficEvent.userId,
  userAgent: trafficEvent.userAgent,
  metadata: trafficEvent.metadata,
  createdAt: trafficEvent.createdAt,
}

function readLocale(metadata: unknown): string | null {
  if (!metadata) return null
  if (typeof metadata === "string") {
    try {
      const parsed = JSON.parse(metadata) as Record<string, unknown>
      return typeof parsed.locale === "string" ? parsed.locale : null
    } catch {
      return null
    }
  }
  if (typeof metadata === "object") {
    const value = (metadata as Record<string, unknown>).locale
    return typeof value === "string" ? value : null
  }
  return null
}

function toEvent(row: {
  id: string
  eventType: string
  path: string | null
  referrer: string | null
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  sessionId: string | null
  userId: string | null
  userAgent: string | null
  metadata: unknown
  createdAt: Date
}): StatsEvent {
  return {
    id: row.id,
    eventType: row.eventType,
    path: row.path,
    referrer: row.referrer,
    utmSource: row.utmSource,
    utmMedium: row.utmMedium,
    utmCampaign: row.utmCampaign,
    sessionId: row.sessionId,
    userId: row.userId,
    userAgent: row.userAgent,
    locale: readLocale(row.metadata),
    createdAt: new Date(row.createdAt),
  }
}

/** Récupère l'horodatage de première vue pour un lot d'identifiants de session. */
async function loadFirstSeen(
  sessionIds: string[]
): Promise<Map<string, number>> {
  const map = new Map<string, number>()
  const unique = Array.from(new Set(sessionIds))
  const CHUNK = 800

  for (let index = 0; index < unique.length; index += CHUNK) {
    const chunk = unique.slice(index, index + CHUNK)
    if (chunk.length === 0) continue
    const rows = await db
      .select({
        sessionId: trafficEvent.sessionId,
        firstSeen: sql<string>`min(${trafficEvent.createdAt})`,
      })
      .from(trafficEvent)
      .where(inArray(trafficEvent.sessionId, chunk))
      .groupBy(trafficEvent.sessionId)

    for (const row of rows) {
      if (!row.sessionId) continue
      map.set(row.sessionId, new Date(row.firstSeen).getTime())
    }
  }

  return map
}

export async function loadRangeEvents(range: StatsRange): Promise<RangeEvents> {
  const [currentRows, previousRows] = await Promise.all([
    db
      .select(selectColumns)
      .from(trafficEvent)
      .where(
        and(gte(trafficEvent.createdAt, range.from), lt(trafficEvent.createdAt, range.to))
      )
      .orderBy(asc(trafficEvent.createdAt))
      .limit(MAX_STATS_EVENTS + 1),
    db
      .select(selectColumns)
      .from(trafficEvent)
      .where(
        and(
          gte(trafficEvent.createdAt, range.previousFrom),
          lt(trafficEvent.createdAt, range.previousTo)
        )
      )
      .orderBy(asc(trafficEvent.createdAt))
      .limit(MAX_STATS_EVENTS + 1),
  ])

  const truncated =
    currentRows.length > MAX_STATS_EVENTS || previousRows.length > MAX_STATS_EVENTS

  const current = currentRows.slice(0, MAX_STATS_EVENTS).map(toEvent)
  const previous = previousRows.slice(0, MAX_STATS_EVENTS).map(toEvent)

  const sessionIds = current
    .map((event) => event.sessionId)
    .filter((id): id is string => typeof id === "string" && id.length > 0)

  const firstSeenBySession = await loadFirstSeen(sessionIds)

  return { current, previous, firstSeenBySession, truncated }
}

/** Compte les visiteurs actifs sur les 5 dernières minutes (toutes périodes). */
export async function countActiveVisitors(now: Date = new Date()): Promise<number> {
  const since = new Date(now.getTime() - 5 * 60_000)
  const [row] = await db
    .select({
      total: sql<number>`count(distinct coalesce(${trafficEvent.sessionId}, ${trafficEvent.id}))::int`,
    })
    .from(trafficEvent)
    .where(gte(trafficEvent.createdAt, since))
  return Number(row?.total ?? 0)
}
