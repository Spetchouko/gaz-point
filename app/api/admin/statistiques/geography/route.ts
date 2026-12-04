import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { serverCache } from "@/lib/server-cache"
import {
  buildDeviceBreakdown,
  buildGeoBreakdown,
  buildTechBreakdown,
  summarizeSessions,
} from "@/lib/analytics/aggregate"
import {
  DEVICE_LABELS,
  resolveStatsRangeFromSearchParams,
} from "@/lib/analytics/stats"
import { loadRangeEvents } from "@/lib/analytics/queries"

export const dynamic = "force-dynamic"

/**
 * GET /api/admin/statistiques/geography
 * Répartition géographique (déduite de la langue, sans IP) et appareils.
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("statistiques")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const now = new Date()
    const range = resolveStatsRangeFromSearchParams(req.nextUrl.searchParams, now)
    const cacheKey = `admin:stats:geo:${range.key}:${range.from.toISOString()}:${range.to.toISOString()}`
    const cached = serverCache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json({ ...cached, cached: true })
    }

    const { current } = await loadRangeEvents(range)
    const sessions = summarizeSessions(current)
    const geo = buildGeoBreakdown(sessions)

    const response = {
      range: {
        key: range.key,
        label: range.label,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        days: range.days,
      },
      hasData: sessions.length > 0,
      visitors: sessions.length,
      countries: geo.countries,
      regions: geo.regions,
      devices: buildDeviceBreakdown(sessions, DEVICE_LABELS),
      browsers: buildTechBreakdown(sessions, "browser"),
      operatingSystems: buildTechBreakdown(sessions, "os"),
      sampling: {
        // La géolocalisation précise n'est jamais collectée : la zone est
        // déduite de la langue du navigateur, ce qui la rend approximative.
        geoSource: "locale" as const,
      },
    }

    serverCache.set(cacheKey, response, { ttlMs: 60_000, tags: ["admin", "stats"] })
    return NextResponse.json(response)
  } catch (error) {
    console.error("[admin/statistiques/geography] error:", error)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des données géographiques" },
      { status: 500 }
    )
  }
}
