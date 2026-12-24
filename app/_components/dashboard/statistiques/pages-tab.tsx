"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowDownUp, FileText, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { useDebouncedValue } from "@/lib/use-debounced-value"
import { formatDuration, formatNumber, formatPercent } from "@/lib/analytics/stats"
import { TablePagination } from "@/app/_components/dashboard/admin/table-pagination"
import type { PageRow, PagesResponse } from "./types"
import {
  BarList,
  DataTable,
  EmptyPanel,
  ErrorPanel,
  SectionCard,
  TrendBadge,
} from "./ui"

const SORT_OPTIONS = [
  { value: "views", label: "Pages vues" },
  { value: "visitors", label: "Visiteurs uniques" },
  { value: "averageSeconds", label: "Temps de consultation" },
  { value: "exitRate", label: "Taux de sortie" },
] as const

type SortKey = (typeof SORT_OPTIONS)[number]["value"]

export function PagesTab({
  query,
  refreshKey,
  periodLabel,
}: {
  query: string
  refreshKey: number
  periodLabel: string
}) {
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 300)
  const [sort, setSort] = useState<SortKey>("views")
  const [direction, setDirection] = useState<"asc" | "desc">("desc")
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PagesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, sort, direction])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams(query)
    params.set("search", debouncedSearch)
    params.set("sort", sort)
    params.set("direction", direction)
    params.set("page", String(page))
    params.set("pageSize", "10")

    setLoading(true)
    setError(null)
    fetch(`/api/admin/statistiques/pages?${params.toString()}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(payload?.error ?? `Erreur ${response.status}`)
        }
        setData((await response.json()) as PagesResponse)
        setLoading(false)
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return
        setError(caught instanceof Error ? caught.message : "Erreur de chargement")
        setLoading(false)
      })

    return () => controller.abort()
  }, [query, debouncedSearch, sort, direction, page, refreshKey])

  const distribution = useMemo(
    () =>
      (data?.distribution ?? []).map((row) => ({
        key: row.path,
        label: row.label,
        value: row.views,
      })),
    [data]
  )

  const columns = [
    {
      key: "page",
      header: "Page",
      render: (row: PageRow) => (
        <div className="min-w-0 max-w-[22rem]">
          <p className="truncate text-sm font-medium text-foreground">{row.label}</p>
          <p className="truncate text-[11px] text-muted-foreground">{row.path}</p>
        </div>
      ),
    },
    {
      key: "views",
      header: "Vues",
      className: "text-right tabular-nums",
      render: (row: PageRow) => formatNumber(row.views),
    },
    {
      key: "visitors",
      header: "Visiteurs",
      className: "text-right tabular-nums",
      render: (row: PageRow) => formatNumber(row.visitors),
    },
    {
      key: "averageSeconds",
      header: "Temps moyen",
      className: "text-right tabular-nums whitespace-nowrap",
      render: (row: PageRow) =>
        row.averageSeconds > 0 ? formatDuration(row.averageSeconds) : "—",
    },
    {
      key: "exitRate",
      header: "Taux de sortie",
      className: "text-right tabular-nums",
      render: (row: PageRow) => formatPercent(row.exitRate),
    },
    {
      key: "trend",
      header: "Évolution",
      className: "text-right",
      render: (row: PageRow) => <TrendBadge trend={row.trend} />,
    },
  ]

  return (
    <SectionCard
      title="Pages les plus visitées"
      description={`Classement sur ${periodLabel.toLowerCase()} — recherche, tri et pagination`}
      icon={<FileText className="size-5" />}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher une page…"
              aria-label="Rechercher une page par nom ou URL"
              className="admin-input admin-input--sm w-52 pl-8"
            />
          </div>
          <label className="sr-only" htmlFor="pages-sort">
            Trier par
          </label>
          <select
            id="pages-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="admin-input admin-input--sm"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setDirection((value) => (value === "desc" ? "asc" : "desc"))}
            className="admin-btn admin-btn--outline admin-btn--sm"
            aria-label={direction === "desc" ? "Tri décroissant" : "Tri croissant"}
            title={direction === "desc" ? "Tri décroissant" : "Tri croissant"}
          >
            <ArrowDownUp className="size-3.5" />
            <span className="hidden sm:inline">
              {direction === "desc" ? "Décroissant" : "Croissant"}
            </span>
          </button>
        </div>
      }
    >
      {error && <ErrorPanel message={error} />}

      {!error && (loading && !data ? (
        <div className="space-y-2 py-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="admin-skeleton admin-skeleton--text h-9" />
          ))}
        </div>
      ) : !data || !data.hasData ? (
        <EmptyPanel
          title="Aucune page mesurée sur cette période"
          description="Les pages vues sont enregistrées après acceptation du suivi d'audience. Dès les premières visites, le classement, les temps de consultation et les taux de sortie apparaîtront ici."
          icon={<FileText className="size-6" />}
        />
      ) : (
        <>
          <div className={loading ? "pointer-events-none opacity-60 transition-opacity" : ""}>
            <DataTable
              columns={columns}
              rows={data.rows}
              keyOf={(row) => row.path}
              empty={
                <EmptyPanel
                  title="Aucun résultat"
                  description="Aucune page ne correspond à cette recherche. Essayez un autre nom ou une autre URL."
                  icon={<Search className="size-6" />}
                  compact
                />
              }
            />
          </div>
          <TablePagination
            pagination={data.pagination}
            onPageChange={setPage}
            disabled={loading}
          />
        </>
      ))}

      {data && data.hasData && distribution.length > 0 && (
        <div className="mt-6 border-t border-border pt-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Répartition des vues (top 8)
          </p>
          <BarList rows={distribution} valueLabel="vues" />
        </div>
      )}
    </SectionCard>
  )
}
