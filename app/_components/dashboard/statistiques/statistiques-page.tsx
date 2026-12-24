"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Activity,
  BarChart3,
  CalendarDays,
  Globe2,
  LayoutDashboard,
  LineChart,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { AdminPageHeader } from "@/app/_components/dashboard/admin"
import { cn } from "@/lib/utils"
import {
  isStatsPeriodKey,
  toDateInputValue,
  type StatsPeriodKey,
} from "@/lib/analytics/stats"
import type {
  AcquisitionResponse,
  BehaviorResponse,
  GeographyResponse,
  OverviewResponse,
  SeoResponse,
  StatsTab,
} from "./types"
import {
  AcquisitionTab,
  BehaviorTab,
  GeographyTab,
  OverviewTab,
  SeoTab,
} from "./tabs"
import { PagesTab } from "./pages-tab"

type TabDefinition = {
  key: StatsTab
  label: string
  shortLabel: string
  icon: typeof BarChart3
  endpoint: string
}

const TABS: TabDefinition[] = [
  {
    key: "overview",
    label: "Vue d'ensemble",
    shortLabel: "Vue d'ensemble",
    icon: LayoutDashboard,
    endpoint: "/api/admin/statistiques/overview",
  },
  {
    key: "behavior",
    label: "Comportement",
    shortLabel: "Comportement",
    icon: Activity,
    endpoint: "/api/admin/statistiques/behavior",
  },
  {
    key: "pages",
    label: "Pages",
    shortLabel: "Pages",
    icon: BarChart3,
    endpoint: "/api/admin/statistiques/pages",
  },
  {
    key: "seo",
    label: "SEO & Search Console",
    shortLabel: "SEO",
    icon: Search,
    endpoint: "/api/admin/statistiques/seo",
  },
  {
    key: "geography",
    label: "Géographie & appareils",
    shortLabel: "Géographie",
    icon: Globe2,
    endpoint: "/api/admin/statistiques/geography",
  },
  {
    key: "acquisition",
    label: "Acquisition",
    shortLabel: "Acquisition",
    icon: LineChart,
    endpoint: "/api/admin/statistiques/acquisition",
  },
]

const PERIOD_OPTIONS: Array<{ key: StatsPeriodKey; label: string }> = [
  { key: "today", label: "Aujourd'hui" },
  { key: "7", label: "7 jours" },
  { key: "30", label: "30 jours" },
  { key: "90", label: "90 jours" },
  { key: "year", label: "Cette année" },
  { key: "custom", label: "Personnalisée" },
]

function rangeQuery(period: StatsPeriodKey, from: string, to: string): string {
  const params = new URLSearchParams()
  params.set("period", period)
  if (period === "custom") {
    if (from) params.set("from", from)
    if (to) params.set("to", to)
  }
  return params.toString()
}

type FetchState<T> = {
  data: T | null
  tab: StatsTab | null
  loading: boolean
  error: string | null
}

function emptyState<T>(): FetchState<T> {
  return { data: null, tab: null, loading: true, error: null }
}

export function StatistiquesPage({ initialPeriod }: { initialPeriod?: string }) {
  const [tab, setTab] = useState<StatsTab>("overview")
  const [period, setPeriod] = useState<StatsPeriodKey>(
    isStatsPeriodKey(initialPeriod) ? initialPeriod : "30"
  )
  const [customFrom, setCustomFrom] = useState(() =>
    toDateInputValue(new Date(Date.now() - 29 * 86_400_000))
  )
  const [customTo, setCustomTo] = useState(() => toDateInputValue(new Date()))
  const [refreshKey, setRefreshKey] = useState(0)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const query = useMemo(
    () => rangeQuery(period, customFrom, customTo),
    [period, customFrom, customTo]
  )

  const cache = useRef(new Map<string, unknown>())
  const activeTab = TABS.find((entry) => entry.key === tab) ?? TABS[0]

  const [state, setState] = useState<FetchState<unknown>>(() => emptyState())
  // Les données d'un onglet ne doivent jamais être rendues dans un autre onglet
  // pendant la transition : chaque réponse a sa propre forme.
  const activeData = state.tab === tab ? state.data : null
  const activeLoading = state.tab === tab ? state.loading : true
  const activeError = state.tab === tab ? state.error : null

  useEffect(() => {
    if (tab === "pages") return
    const cacheKey = `${activeTab.endpoint}?${query}`
    const cached = cache.current.get(cacheKey)
    if (cached && refreshKey === 0) {
      setState({ data: cached, tab, loading: false, error: null })
      return
    }

    const controller = new AbortController()
    // On ne conserve les données précédentes que pour le même onglet : les
    // réponses ont des formes différentes et ne sont pas interchangeables.
    setState((current) => ({
      data: current.tab === tab ? current.data : null,
      tab,
      loading: true,
      error: null,
    }))

    fetch(`${activeTab.endpoint}?${query}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(
            payload?.error ?? `Erreur ${response.status} lors du chargement`
          )
        }
        const payload = (await response.json()) as unknown
        cache.current.set(cacheKey, payload)
        setState({ data: payload, tab, loading: false, error: null })
        setLastUpdated(new Date())
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState((current) => ({
          data: current.tab === tab ? current.data : null,
          tab,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Impossible de charger les statistiques",
        }))
      })

    return () => controller.abort()
    // refreshKey force volontairement un nouveau chargement.
  }, [activeTab.endpoint, query, refreshKey, tab])

  const refresh = useCallback(() => {
    cache.current.clear()
    setRefreshKey((value) => value + 1)
  }, [])

  const changePeriod = (next: StatsPeriodKey) => {
    setPeriod(next)
    if (next === "custom") {
      const today = new Date()
      setCustomTo(toDateInputValue(today))
      setCustomFrom(toDateInputValue(new Date(today.getTime() - 29 * 86_400_000)))
    }
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Statistiques et Analytics"
        subtitle="Audience, comportement, SEO et acquisition — données first-party réelles"
        icon={<BarChart3 className="size-5" />}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={state.loading}
          >
            <RefreshCw className={cn("size-4", state.loading && "animate-spin")} />
            <span className="ml-2 hidden sm:inline">Actualiser</span>
          </Button>
        }
      />

      {/* Filtres de période */}
      <div className="admin-card p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Période analysée">
            <span className="mr-1 hidden items-center gap-1.5 text-xs font-medium text-muted-foreground sm:flex">
              <CalendarDays className="size-3.5" />
              Période
            </span>
            {PERIOD_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => changePeriod(option.key)}
                aria-pressed={period === option.key}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  period === option.key
                    ? "border-green-600/30 bg-green-50 text-green-800"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {period === "custom" && (
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground" htmlFor="stats-from">
                  Du
                </label>
                <input
                  id="stats-from"
                  type="date"
                  value={customFrom}
                  max={customTo}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  className="admin-input admin-input--sm w-[9.5rem]"
                />
                <label className="text-xs text-muted-foreground" htmlFor="stats-to">
                  au
                </label>
                <input
                  id="stats-to"
                  type="date"
                  value={customTo}
                  min={customFrom}
                  max={toDateInputValue(new Date())}
                  onChange={(event) => setCustomTo(event.target.value)}
                  className="admin-input admin-input--sm w-[9.5rem]"
                />
              </div>
            )}
            <span className="text-[11px] text-muted-foreground">
              {lastUpdated
                ? `Actualisé à ${lastUpdated.toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : "Chargement…"}
            </span>
          </div>
        </div>
      </div>

      {/* Onglets */}
      <div className="admin-card overflow-hidden p-1">
        <div
          className="admin-scroll-thin flex items-center gap-1 overflow-x-auto"
          role="tablist"
          aria-label="Sections statistiques"
        >
          {TABS.map((entry) => {
            const Icon = entry.icon
            const active = tab === entry.key
            return (
              <button
                key={entry.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(entry.key)}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:text-sm",
                  active
                    ? "bg-green-50 text-green-800"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                <span className="hidden sm:inline">{entry.label}</span>
                <span className="sm:hidden">{entry.shortLabel}</span>
              </button>
            )
          })}
        </div>
      </div>

      {tab === "overview" && (
        <OverviewTab
          data={activeData as OverviewResponse | null}
          loading={activeLoading}
          error={activeError}
          onRetry={refresh}
        />
      )}
      {tab === "behavior" && (
        <BehaviorTab
          data={activeData as BehaviorResponse | null}
          loading={activeLoading}
          error={activeError}
          onRetry={refresh}
        />
      )}
      {tab === "pages" && (
        <PagesTab query={query} refreshKey={refreshKey} periodLabel={period} />
      )}
      {tab === "seo" && (
        <SeoTab
          data={activeData as SeoResponse | null}
          loading={activeLoading}
          error={activeError}
          onRetry={refresh}
        />
      )}
      {tab === "geography" && (
        <GeographyTab
          data={activeData as GeographyResponse | null}
          loading={activeLoading}
          error={activeError}
          onRetry={refresh}
        />
      )}
      {tab === "acquisition" && (
        <AcquisitionTab
          data={activeData as AcquisitionResponse | null}
          loading={activeLoading}
          error={activeError}
          onRetry={refresh}
        />
      )}

      <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-green-700" />
        <p>
          <span className="font-medium text-foreground">Mesure respectueuse de la vie privée.</span>{" "}
          Les statistiques proviennent uniquement des événements collectés après consentement.
          Aucun mot de passe, code de vérification, donnée bancaire ou adresse IP n'est stocké.
          Les données Google Search Console ne sont affichées que si l'intégration est configurée.
        </p>
        <Sparkles className="mt-0.5 hidden size-4 shrink-0 text-amber-500 sm:block" />
      </div>
    </div>
  )
}
