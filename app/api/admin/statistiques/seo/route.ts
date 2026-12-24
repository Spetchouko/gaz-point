import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { serverCache } from "@/lib/server-cache"
import { auditSeo } from "@/lib/analytics/seo-audit"
import { resolveStatsRangeFromSearchParams } from "@/lib/analytics/stats"
import {
  getSearchConsoleConfig,
  getSearchConsolePerformance,
  listSearchConsoleSites,
} from "@/lib/analytics/search-console"

export const dynamic = "force-dynamic"

const SEO_CACHE_KEY = "admin:stats:seo:metadata"

/**
 * GET /api/admin/statistiques/seo
 *
 * Deux natures de données clairement séparées :
 *  - `metadata` : audit technique calculé à partir du code source des pages ;
 *  - `searchConsole` : performances Google, uniquement si le service est connecté.
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("statistiques")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const now = new Date()
    const range = resolveStatsRangeFromSearchParams(req.nextUrl.searchParams, now)

    let metadata = serverCache.get<Awaited<ReturnType<typeof auditSeo>>>(SEO_CACHE_KEY)
    if (!metadata) {
      metadata = await auditSeo()
      serverCache.set(SEO_CACHE_KEY, metadata, { ttlMs: 5 * 60_000, tags: ["admin", "stats", "seo"] })
    }

    const config = getSearchConsoleConfig()
    let sites: string[] = []
    if (config.configured) {
      const sitesResult = await listSearchConsoleSites()
      if (sitesResult.status === "ok") sites = sitesResult.sites
    }

    const searchConsole = config.configured
      ? await getSearchConsolePerformance(range.from, range.to)
      : ({ status: "not_configured", config } as const)

    return NextResponse.json({
      range: {
        key: range.key,
        label: range.label,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        days: range.days,
      },
      metadata,
      searchConsole:
        searchConsole.status === "not_configured"
          ? {
              status: "not_configured",
              config: searchConsole.config,
              availableSites: sites,
            }
          : searchConsole.status === "ok"
            ? { status: "ok", data: searchConsole.data, availableSites: sites }
            : { status: "error", message: searchConsole.message, config },
    })
  } catch (error) {
    console.error("[admin/statistiques/seo] error:", error)
    return NextResponse.json(
      { error: "Erreur lors de l'analyse SEO" },
      { status: 500 }
    )
  }
}
