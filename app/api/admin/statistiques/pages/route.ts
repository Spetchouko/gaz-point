import { NextRequest, NextResponse } from "next/server"
import { requireModuleApi } from "@/lib/session"
import { serverCache } from "@/lib/server-cache"
import { buildPageTable, summarizeSessions } from "@/lib/analytics/aggregate"
import { pageLabel, resolveStatsRangeFromSearchParams } from "@/lib/analytics/stats"
import { loadRangeEvents } from "@/lib/analytics/queries"

export const dynamic = "force-dynamic"

const SORT_KEYS = ["views", "visitors", "averageSeconds", "exitRate"] as const
type SortKey = (typeof SORT_KEYS)[number]

function isSortKey(value: unknown): value is SortKey {
  return typeof value === "string" && (SORT_KEYS as readonly string[]).includes(value)
}

/**
 * GET /api/admin/statistiques/pages
 * Classement des pages les plus visitées (tri, recherche, pagination).
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("statistiques")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const now = new Date()
    const params = req.nextUrl.searchParams
    const range = resolveStatsRangeFromSearchParams(params, now)
    const search = (params.get("search") ?? "").trim().toLowerCase().slice(0, 120)
    const sortKey: SortKey = isSortKey(params.get("sort")) ? (params.get("sort") as SortKey) : "views"
    const sortDirection = params.get("direction") === "asc" ? "asc" : "desc"
    const page = Math.max(1, Math.min(500, Number(params.get("page") ?? 1) || 1))
    const pageSize = Math.max(5, Math.min(50, Number(params.get("pageSize") ?? 10) || 10))

    const cacheKey = `admin:stats:pages:${range.key}:${range.from.toISOString()}:${range.to.toISOString()}`
    let rows = serverCache.get<ReturnType<typeof buildPageTable>>(cacheKey)

    if (!rows) {
      const { current, previous } = await loadRangeEvents(range)
      const sessions = summarizeSessions(current)
      rows = buildPageTable(current, previous, sessions)
      serverCache.set(cacheKey, rows, { ttlMs: 60_000, tags: ["admin", "stats"] })
    }

    const filtered = search
      ? rows.filter(
          (row) =>
            row.path.toLowerCase().includes(search) ||
            row.label.toLowerCase().includes(search) ||
            pageLabel(row.path).toLowerCase().includes(search)
        )
      : rows

    const sorted = [...filtered].sort((a, b) => {
      const left = a[sortKey]
      const right = b[sortKey]
      const comparison = typeof left === "number" && typeof right === "number" ? left - right : 0
      return sortDirection === "asc" ? comparison : -comparison
    })

    const total = sorted.length
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const safePage = Math.min(page, totalPages)
    const offset = (safePage - 1) * pageSize

    return NextResponse.json({
      range: {
        key: range.key,
        label: range.label,
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        days: range.days,
      },
      rows: sorted.slice(offset, offset + pageSize),
      distribution: rows.slice(0, 8).map((row) => ({
        path: row.path,
        label: row.label,
        views: row.views,
      })),
      pagination: {
        page: safePage,
        pageSize,
        total,
        totalPages,
      },
      hasData: rows.length > 0,
    })
  } catch (error) {
    console.error("[admin/statistiques/pages] error:", error)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des pages les plus visitées" },
      { status: 500 }
    )
  }
}
