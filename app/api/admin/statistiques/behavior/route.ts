import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { serverCache } from "@/lib/server-cache"
import {
  buildConversions,
  buildEntryExit,
  buildEventStats,
  buildJourneys,
  buildPageTable,
  computeTotals,
  summarizeSessions,
  withTrends,
} from "@/lib/analytics/aggregate"
import { resolveStatsRangeFromSearchParams } from "@/lib/analytics/stats"
import { loadRangeEvents } from "@/lib/analytics/queries"

export const dynamic = "force-dynamic"

/**
 * GET /api/admin/statistiques/behavior
 * Comportement des visiteurs : entrées/sorties, parcours, événements métier.
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("statistiques")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const now = new Date()
    const range = resolveStatsRangeFromSearchParams(req.nextUrl.searchParams, now)
    const cacheKey = `admin:stats:behavior:${range.key}:${range.from.toISOString()}:${range.to.toISOString()}`
    const cached = serverCache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json({ ...cached, cached: true })
    }

    const { current, previous, firstSeenBySession, truncated } = await loadRangeEvents(range)
    const sessions = summarizeSessions(current)
    const currentTotals = computeTotals(current, firstSeenBySession, now)
    const previousTotals = computeTotals(previous, firstSeenBySession, now)

    const response = {
      range: {
        key: range.key,
        label: range.label,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        days: range.days,
      },
      hasData: current.length > 0,
      truncated,
      totals: withTrends(currentTotals, previousTotals),
      entryExit: buildEntryExit(sessions),
      journeys: buildJourneys(sessions),
      events: buildEventStats(current, previous),
      conversions: buildConversions(current, previous),
      topPages: buildPageTable(current, previous, sessions).slice(0, 8),
    }

    serverCache.set(cacheKey, response, { ttlMs: 60_000, tags: ["admin", "stats"] })
    return NextResponse.json(response)
  } catch (error) {
    console.error("[admin/statistiques/behavior] error:", error)
    return NextResponse.json(
      { error: "Erreur lors de la récupération du comportement des visiteurs" },
      { status: 500 }
    )
  }
}
