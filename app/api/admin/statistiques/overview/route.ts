import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { serverCache } from "@/lib/server-cache"
import {
  buildHourlyFrequency,
  buildNewReturningSeries,
  buildSourceBreakdown,
  buildTrafficSeries,
  buildWeekdayFrequency,
  computeTotals,
  summarizeSessions,
  withTrends,
} from "@/lib/analytics/aggregate"
import {
  resolveStatsRangeFromSearchParams,
  STATS_SOURCE_LABELS,
} from "@/lib/analytics/stats"
import { countActiveVisitors, loadRangeEvents } from "@/lib/analytics/queries"

export const dynamic = "force-dynamic"

/**
 * GET /api/admin/statistiques/overview
 * Indicateurs globaux, courbes de trafic et sources d'acquisition.
 * Données strictement issues de traffic_event (aucune valeur inventée).
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("statistiques")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const now = new Date()
    const range = resolveStatsRangeFromSearchParams(req.nextUrl.searchParams, now)
    const cacheKey = `admin:stats:overview:${range.key}:${range.from.toISOString()}:${range.to.toISOString()}`
    const cached = serverCache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json({ ...cached, cached: true })
    }

    const [{ current, previous, firstSeenBySession, truncated }, activeVisitors] =
      await Promise.all([loadRangeEvents(range), countActiveVisitors(now)])

    const currentTotals = computeTotals(current, firstSeenBySession, now)
    currentTotals.activeVisitors = activeVisitors
    const previousTotals = computeTotals(previous, firstSeenBySession, now)
    const totals = withTrends(currentTotals, previousTotals)

    const sessions = summarizeSessions(current)
    const traffic = buildTrafficSeries(current, range)

    const response = {
      range: {
        key: range.key,
        label: range.label,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        previousFrom: range.previousFrom.toISOString(),
        previousTo: range.previousTo.toISOString(),
        days: range.days,
        fromInput: range.fromInput,
        toInput: range.toInput,
      },
      totals,
      hasData: current.length > 0,
      truncated,
      traffic: {
        granularity: traffic.granularity,
        points: traffic.points,
      },
      newReturning: buildNewReturningSeries(current, firstSeenBySession, range),
      frequency: {
        hourly: buildHourlyFrequency(current),
        weekday: buildWeekdayFrequency(current),
      },
      sources: buildSourceBreakdown(sessions, STATS_SOURCE_LABELS),
    }

    serverCache.set(cacheKey, response, { ttlMs: 60_000, tags: ["admin", "stats"] })
    return NextResponse.json(response)
  } catch (error) {
    console.error("[admin/statistiques/overview] error:", error)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des statistiques globales" },
      { status: 500 }
    )
  }
}
