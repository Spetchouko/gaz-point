import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { serverCache } from "@/lib/server-cache"
import {
  buildSourceBreakdown,
  buildUtmBreakdown,
  summarizeSessions,
} from "@/lib/analytics/aggregate"
import {
  resolveStatsRangeFromSearchParams,
  STATS_SOURCE_LABELS,
  type StatsPeriodKey,
} from "@/lib/analytics/stats"
import { loadRangeEvents } from "@/lib/analytics/queries"
import { getPubliciteStats } from "@/lib/publicite-stats"

export const dynamic = "force-dynamic"

/** Les clés de période publicitaires ne connaissent pas « year ». */
function toPubliciteRangeKey(key: StatsPeriodKey): "today" | "7" | "30" | "90" | "custom" {
  if (key === "year") return "custom"
  return key
}

/**
 * GET /api/admin/statistiques/acquisition
 * Canaux d'acquisition, paramètres UTM et performance publicitaire associée.
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("statistiques")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const now = new Date()
    const range = resolveStatsRangeFromSearchParams(req.nextUrl.searchParams, now)
    const cacheKey = `admin:stats:acquisition:${range.key}:${range.from.toISOString()}:${range.to.toISOString()}`
    const cached = serverCache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json({ ...cached, cached: true })
    }

    const { current } = await loadRangeEvents(range)
    const sessions = summarizeSessions(current)

    const publiciteStats = await getPubliciteStats({
      key: toPubliciteRangeKey(range.key),
      from: range.from,
      to: new Date(range.to.getTime() - 1),
      days: range.days,
      fromInput: range.fromInput,
      toInput: range.toInput,
    }).catch((error) => {
      // Les statistiques publicitaires ne doivent jamais bloquer les
      // statistiques d'audience.
      console.error("[admin/statistiques/acquisition] publicité:", error)
      return null
    })

    const response = {
      range: {
        key: range.key,
        label: range.label,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        days: range.days,
      },
      hasData: sessions.length > 0,
      sources: buildSourceBreakdown(sessions, STATS_SOURCE_LABELS),
      utm: buildUtmBreakdown(sessions),
      publicite: publiciteStats
        ? {
            totals: publiciteStats.totals,
            byAd: publiciteStats.byAd,
            bySource: publiciteStats.bySource,
            byConversion: publiciteStats.byConversion,
          }
        : null,
    }

    serverCache.set(cacheKey, response, { ttlMs: 60_000, tags: ["admin", "stats"] })
    return NextResponse.json(response)
  } catch (error) {
    console.error("[admin/statistiques/acquisition] error:", error)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des sources d'acquisition" },
      { status: 500 }
    )
  }
}
