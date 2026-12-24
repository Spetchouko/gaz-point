"use client"

import { useMemo, useState } from "react"
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  FileText,
  Globe2,
  Link2,
  ListChecks,
  LogOut,
  MapPin,
  Monitor,
  MousePointer,
  Percent,
  RefreshCw,
  Repeat,
  Search,
  ShieldCheck,
  Smartphone,
  Tablet,
  Target,
  TrendingUp,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  formatDuration,
  formatNumber,
  formatPercent,
} from "@/lib/analytics/stats"
import {
  BreakdownPie,
  HourlyFrequencyChart,
  NewReturningChart,
  SeoDailyChart,
  SourcePie,
  TrafficChart,
  WeekdayChart,
} from "./charts"
import type {
  AcquisitionResponse,
  BehaviorResponse,
  BreakdownRow,
  ConversionRow,
  EventTypeStat,
  GeographyResponse,
  OverviewResponse,
  PageRow,
  SeoMetadataPage,
  SeoResponse,
} from "./types"
import {
  BarList,
  DataTable,
  EmptyPanel,
  ErrorPanel,
  KpiCard,
  LoadingGrid,
  SectionCard,
  SplitList,
  TrendBadge,
} from "./ui"

type TabProps<T> = {
  data: T | null
  loading: boolean
  error: string | null
  onRetry: () => void
}

/* ------------------------------- VUE D'ENSEMBLE ------------------------------ */

export function OverviewTab({ data, loading, error, onRetry }: TabProps<OverviewResponse>) {
  if (error) return <ErrorPanel message={error} onRetry={onRetry} />
  if (!data) return <LoadingGrid count={8} />

  const { totals, range } = data
  const trends = totals.trends
  const granularityLabel =
    data.traffic.granularity === "day"
      ? "par jour"
      : data.traffic.granularity === "week"
        ? "par semaine"
        : "par mois"

  return (
    <div className="space-y-4">
      <div className={cn("admin-grid admin-grid--4", loading && "opacity-60")}>
        <KpiCard
          title="Visiteurs uniques"
          value={formatNumber(totals.uniqueVisitors)}
          icon={<Users className="size-5" />}
          iconColor="green"
          hint={`sur ${range.label.toLowerCase()}`}
          trend={trends.uniqueVisitors}
        />
        <KpiCard
          title="Visites"
          value={formatNumber(totals.visits)}
          icon={<MousePointer className="size-5" />}
          iconColor="blue"
          hint="sessions ouvertes"
          trend={trends.visits}
        />
        <KpiCard
          title="Pages vues"
          value={formatNumber(totals.pageviews)}
          icon={<FileText className="size-5" />}
          iconColor="orange"
          hint={`${formatNumber(totals.pagesPerVisit)} page(s) / visite`}
          trend={trends.pageviews}
        />
        <KpiCard
          title="Visiteurs actifs"
          value={formatNumber(totals.activeVisitors)}
          icon={<Activity className="size-5" />}
          iconColor="emerald"
          hint="sur les 5 dernières minutes"
          badge={{ label: "En direct", variant: "success" }}
        />
        <KpiCard
          title="Durée moyenne"
          value={formatDuration(totals.averageSessionSeconds)}
          icon={<Clock className="size-5" />}
          iconColor="purple"
          hint="par session"
          trend={trends.averageSessionSeconds}
        />
        <KpiCard
          title="Taux de rebond"
          value={formatPercent(totals.bounceRate)}
          icon={<LogOut className="size-5" />}
          iconColor="red"
          hint="sessions à une seule page"
          trend={trends.bounceRate}
        />
        <KpiCard
          title="Nouveaux visiteurs"
          value={formatNumber(totals.newVisitors)}
          icon={<UserPlus className="size-5" />}
          iconColor="green"
          hint="première visite"
          trend={trends.newVisitors}
        />
        <KpiCard
          title="Visiteurs récurrents"
          value={formatNumber(totals.returningVisitors)}
          icon={<Repeat className="size-5" />}
          iconColor="blue"
          hint="déjà venus auparavant"
          trend={trends.returningVisitors}
        />
      </div>

      {data.truncated && (
        <div className="admin-alert admin-alert--warning flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p className="text-xs">
            Volume très élevé sur cette période : les indicateurs sont calculés sur un
            échantillon des événements les plus récents. Réduisez la période pour une
            précision maximale.
          </p>
        </div>
      )}

      {!data.hasData ? (
        <SectionCard
          title="Aucune donnée sur cette période"
          description="La collecte est active, mais aucun événement n'a encore été enregistré."
          icon={<Database className="size-5" />}
        >
          <EmptyPanel
            title="Les statistiques apparaîtront dès les premières visites"
            description="Les pages vues et les événements sont enregistrés uniquement après acceptation de la bannière de suivi d'audience. Aucune donnée n'est inventée : les cartes ci-dessus restent à zéro tant que la collecte n'a pas démarré."
            icon={<BarChart3 className="size-6" />}
          />
        </SectionCard>
      ) : (
        <>
          <SectionCard
            title="Évolution du trafic"
            description={`Visiteurs uniques, sessions et pages vues ${granularityLabel} — ${range.label.toLowerCase()}`}
            icon={<TrendingUp className="size-5" />}
          >
            <TrafficChart points={data.traffic.points} />
          </SectionCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard
              title="Nouveaux vs récurrents"
              description="Répartition quotidienne des visiteurs"
              icon={<Users className="size-5" />}
            >
              <NewReturningChart points={data.newReturning} />
            </SectionCard>

            <SectionCard
              title="Sources de trafic"
              description="Origine de la première visite de chaque session"
              icon={<Globe2 className="size-5" />}
            >
              <SourcePie data={data.sources} />
              <div className="mt-2 border-t border-border pt-3">
                <BarList
                  rows={data.sources.map((source) => ({
                    key: source.source,
                    label: source.label,
                    value: source.visitors,
                  }))}
                />
              </div>
            </SectionCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard
              title="Heures d'activité"
              description="Visiteurs uniques par heure (0 h → 23 h)"
              icon={<Clock className="size-5" />}
            >
              <HourlyFrequencyChart data={data.frequency.hourly} />
            </SectionCard>
            <SectionCard
              title="Jours d'activité"
              description="Visiteurs uniques par jour de la semaine"
              icon={<BarChart3 className="size-5" />}
            >
              <WeekdayChart data={data.frequency.weekday} />
            </SectionCard>
          </div>
        </>
      )}
    </div>
  )
}

/* -------------------------------- COMPORTEMENT ------------------------------- */

export function BehaviorTab({ data, loading, error, onRetry }: TabProps<BehaviorResponse>) {
  if (error) return <ErrorPanel message={error} onRetry={onRetry} />
  if (!data) return <LoadingGrid count={4} />

  const { totals } = data
  const trends = totals.trends

  const pageColumns = [
    {
      key: "page",
      header: "Page",
      render: (row: PageRow) => (
        <div className="min-w-0 max-w-[20rem]">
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
  ]

  const eventColumns = [
    {
      key: "event",
      header: "Événement",
      render: (row: EventTypeStat) => (
        <span className="text-sm font-medium text-foreground">{row.label}</span>
      ),
    },
    {
      key: "events",
      header: "Occurrences",
      className: "text-right tabular-nums",
      render: (row: EventTypeStat) => formatNumber(row.events),
    },
    {
      key: "sessions",
      header: "Sessions",
      className: "text-right tabular-nums",
      render: (row: EventTypeStat) => formatNumber(row.sessions),
    },
    {
      key: "trend",
      header: "Évolution",
      className: "text-right",
      render: (row: EventTypeStat) => <TrendBadge trend={row.trend} />,
    },
  ]

  const actionColumns = [
    {
      key: "action",
      header: "Action métier",
      render: (row: ConversionRow) => (
        <span className="text-sm font-medium text-foreground">{row.label}</span>
      ),
    },
    {
      key: "count",
      header: "Période",
      className: "text-right tabular-nums",
      render: (row: ConversionRow) => formatNumber(row.count),
    },
    {
      key: "previous",
      header: "Précédente",
      className: "text-right tabular-nums text-muted-foreground",
      render: (row: ConversionRow) => formatNumber(row.previousCount),
    },
    {
      key: "trend",
      header: "Évolution",
      className: "text-right",
      render: (row: ConversionRow) => <TrendBadge trend={row.trend} />,
    },
  ]

  return (
    <div className="space-y-4">
      <div className={cn("admin-grid admin-grid--4", loading && "opacity-60")}>
        <KpiCard
          title="Pages par visite"
          value={formatNumber(totals.pagesPerVisit)}
          icon={<FileText className="size-5" />}
          iconColor="green"
          hint="profondeur de navigation"
          trend={trends.pagesPerVisit}
        />
        <KpiCard
          title="Temps moyen par page"
          value={formatDuration(totals.averagePageSeconds)}
          icon={<Clock className="size-5" />}
          iconColor="blue"
          hint="estimation entre deux vues"
          trend={trends.averagePageSeconds}
        />
        <KpiCard
          title="Taux de rebond"
          value={formatPercent(totals.bounceRate)}
          icon={<LogOut className="size-5" />}
          iconColor="red"
          hint="une seule page vue"
          trend={trends.bounceRate}
        />
        <KpiCard
          title="Événements collectés"
          value={formatNumber(totals.events)}
          icon={<Activity className="size-5" />}
          iconColor="purple"
          hint="toutes interactions confondues"
        />
      </div>

      {!data.hasData ? (
        <EmptyPanel
          title="Aucun comportement à analyser"
          description="Les entrées/sorties, parcours et actions métier sont calculés à partir des événements consentis. Dès les premières visites, cette section se remplira automatiquement."
          icon={<Activity className="size-6" />}
        />
      ) : (
        <>
          <SectionCard
            title="Pages d'entrée et de sortie"
            description="Top 10 des pages où les sessions commencent et se terminent"
            icon={<ArrowRight className="size-5" />}
          >
            <SplitList
              left={{
                title: "Pages d'entrée",
                rows: data.entryExit.entries.map((row) => ({
                  key: `entry-${row.path}`,
                  label: row.label,
                  value: row.sessions,
                  hint: formatPercent(row.rate),
                })),
              }}
              right={{
                title: "Pages de sortie",
                rows: data.entryExit.exits.map((row) => ({
                  key: `exit-${row.path}`,
                  label: row.label,
                  value: row.sessions,
                  hint: formatPercent(row.rate),
                })),
              }}
            />
          </SectionCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard
              title="Parcours de navigation"
              description="Transitions page → page les plus fréquentes"
              icon={<ListChecks className="size-5" />}
            >
              {data.journeys.length === 0 ? (
                <EmptyPanel
                  title="Pas encore de parcours"
                  description="Un parcours nécessite au moins deux pages vues dans une même session."
                  icon={<ListChecks className="size-5" />}
                  compact
                />
              ) : (
                <ol className="space-y-2">
                  {data.journeys.map((step, index) => (
                    <li
                      key={`${step.from}-${step.to}-${index}`}
                      className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs"
                    >
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">{step.fromLabel}</span>
                      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate font-medium">{step.toLabel}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {formatNumber(step.count)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </SectionCard>

            <SectionCard
              title="Actions GazPoints"
              description="Recherches, réservations, inscriptions et activité vendeur"
              icon={<Target className="size-5" />}
            >
              <DataTable
                columns={actionColumns}
                rows={data.conversions}
                keyOf={(row) => row.key}
                empty={
                  <EmptyPanel
                    title="Aucune action mesurée"
                    description="Les actions apparaissent lorsque les visiteurs recherchent du gaz, consultent une disponibilité ou s'inscrivent."
                    icon={<Target className="size-5" />}
                    compact
                  />
                }
              />
            </SectionCard>
          </div>

          <SectionCard
            title="Événements détaillés"
            description="Toutes les interactions enregistrées sur la période"
            icon={<Activity className="size-5" />}
          >
            <DataTable
              columns={eventColumns}
              rows={data.events}
              keyOf={(row) => row.type}
              empty={
                <EmptyPanel
                  title="Aucun événement"
                  description="Aucun événement métier n'a été enregistré sur cette période."
                  icon={<Activity className="size-5" />}
                  compact
                />
              }
            />
          </SectionCard>

          <SectionCard
            title="Pages les plus vues"
            description="Top 8 des pages sur la période"
            icon={<Eye className="size-5" />}
          >
            <DataTable
              columns={pageColumns}
              rows={data.topPages}
              keyOf={(row) => row.path}
              empty={
                <EmptyPanel
                  title="Aucune page"
                  description="Aucune page vue enregistrée sur cette période."
                  icon={<FileText className="size-5" />}
                  compact
                />
              }
            />
          </SectionCard>
        </>
      )}
    </div>
  )
}

/* ----------------------------------- SEO ------------------------------------ */

type SeoFilter = "all" | "issues" | "missing-description" | "missing-title" | "duplicates"

const SEO_FILTERS: Array<{ key: SeoFilter; label: string }> = [
  { key: "all", label: "Toutes les pages" },
  { key: "issues", label: "Avec anomalies" },
  { key: "missing-description", label: "Description manquante" },
  { key: "missing-title", label: "Titre manquant" },
  { key: "duplicates", label: "Métadonnées dupliquées" },
]

function seoPageColumns() {
  return [
    {
      key: "route",
      header: "Page",
      render: (page: SeoMetadataPage) => (
        <div className="min-w-0 max-w-[20rem]">
          <p className="truncate font-mono text-xs font-medium text-foreground">{page.route}</p>
          <p className="truncate text-[11px] text-muted-foreground">{page.file}</p>
        </div>
      ),
    },
    {
      key: "title",
      header: "Titre SEO",
      className: "text-right whitespace-nowrap",
      render: (page: SeoMetadataPage) => (
        <span
          className={cn(
            "text-xs tabular-nums",
            page.titleTooLong || page.titleTooShort
              ? "font-medium text-amber-700"
              : page.hasTitle
                ? "text-muted-foreground"
                : "font-medium text-red-700"
          )}
        >
          {page.hasTitle ? `${page.titleLength} car.` : "Manquant"}
        </span>
      ),
    },
    {
      key: "description",
      header: "Méta description",
      className: "text-right whitespace-nowrap",
      render: (page: SeoMetadataPage) => (
        <span
          className={cn(
            "text-xs tabular-nums",
            page.descriptionTooLong || page.descriptionTooShort
              ? "font-medium text-amber-700"
              : page.hasDescription
                ? "text-muted-foreground"
                : "font-medium text-red-700"
          )}
        >
          {page.hasDescription ? `${page.descriptionLength} car.` : "Manquante"}
        </span>
      ),
    },
    {
      key: "canonical",
      header: "Canonique",
      className: "text-right",
      render: (page: SeoMetadataPage) =>
        page.canonical ? (
          <CheckCircle2 className="ml-auto size-4 text-green-700" />
        ) : (
          <XCircle className="ml-auto size-4 text-muted-foreground/50" />
        ),
    },
    {
      key: "indexable",
      header: "Indexable",
      className: "text-right",
      render: (page: SeoMetadataPage) =>
        page.indexable ? (
          <span className="admin-badge admin-badge--success">Oui</span>
        ) : (
          <span className="admin-badge admin-badge--neutral">Non</span>
        ),
    },
    {
      key: "issues",
      header: "Anomalies",
      render: (page: SeoMetadataPage) =>
        page.issues.length === 0 ? (
          <span className="text-xs text-muted-foreground">Aucune</span>
        ) : (
          <div className="flex max-w-xs flex-wrap gap-1">
            {page.issues.map((issue) => (
              <span key={issue} className="admin-badge admin-badge--warning text-[10px]">
                {issue}
              </span>
            ))}
          </div>
        ),
    },
  ]
}

export function SeoTab({ data, loading, error, onRetry }: TabProps<SeoResponse>) {
  const [filter, setFilter] = useState<SeoFilter>("all")
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<string | null>(null)

  const metadata = data?.metadata
  const duplicateRoutes = useMemo(() => {
    if (!metadata) return new Set<string>()
    const set = new Set<string>()
    for (const group of metadata.duplicates.titles) group.routes.forEach((route) => set.add(route))
    for (const group of metadata.duplicates.descriptions)
      group.routes.forEach((route) => set.add(route))
    return set
  }, [metadata])

  const filteredPages = useMemo(() => {
    if (!metadata) return []
    const seoPages = metadata.pages.filter((page) => page.group === "public")
    switch (filter) {
      case "issues":
        return seoPages.filter((page) => page.issues.length > 0)
      case "missing-description":
        return seoPages.filter((page) => !page.hasDescription)
      case "missing-title":
        return seoPages.filter((page) => !page.hasTitle)
      case "duplicates":
        return seoPages.filter((page) => duplicateRoutes.has(page.route))
      default:
        return seoPages
    }
  }, [metadata, filter, duplicateRoutes])

  const testConnection = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const response = await fetch("/api/admin/statistiques/seo/connection", {
        method: "POST",
        headers: { accept: "application/json" },
      })
      const payload = (await response.json().catch(() => null)) as
        | { status: string; message?: string; sites?: string[] }
        | null
      if (!payload) {
        setTestResult("Réponse invalide du serveur.")
      } else if (payload.status === "ok") {
        setTestResult(
          `Connexion réussie. Propriétés accessibles : ${(payload.sites ?? []).join(", ") || "aucune"}.`
        )
      } else if (payload.status === "not_configured") {
        setTestResult("Intégration non configurée : renseignez les variables d'environnement.")
      } else {
        setTestResult(`Échec : ${payload.message ?? "erreur inconnue"}`)
      }
    } catch {
      setTestResult("Impossible de contacter le serveur.")
    } finally {
      setTesting(false)
    }
  }

  if (error) return <ErrorPanel message={error} onRetry={onRetry} />
  if (!metadata) return <LoadingGrid count={4} />

  const summary = metadata.summary
  const searchConsole = data?.searchConsole

  return (
    <div className="space-y-4">
      <div className={cn("admin-grid admin-grid--4", loading && "opacity-60")}>
        <KpiCard
          title="Pages auditées"
          value={formatNumber(summary.total)}
          icon={<FileText className="size-5" />}
          iconColor="green"
          hint="pages publiques indexables"
        />
        <KpiCard
          title="Métadonnées complètes"
          value={formatNumber(summary.complete)}
          icon={<CheckCircle2 className="size-5" />}
          iconColor="emerald"
          hint="titre + description + canonique"
        />
        <KpiCard
          title="Titres / descriptions manquants"
          value={`${summary.missingTitle} / ${summary.missingDescription}`}
          icon={<AlertTriangle className="size-5" />}
          iconColor="orange"
          hint="à compléter en priorité"
        />
        <KpiCard
          title="Doublons détectés"
          value={formatNumber(summary.duplicateTitles + summary.duplicateDescriptions)}
          icon={<Link2 className="size-5" />}
          iconColor="purple"
          hint="titres et descriptions identiques"
        />
      </div>

      <div className="admin-alert admin-alert--info flex items-start gap-2">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        <p className="text-xs leading-relaxed">
          <span className="font-medium">Analyse technique — pas une donnée Google.</span>{" "}
          Cette section est calculée en lisant le code source des pages du site (métadonnées
          Next.js). Elle vérifie la présence, la longueur, la canonicalisation et les doublons.
          Les performances Google (impressions, clics, CTR, position) proviennent uniquement de
          Search Console lorsqu'elle est connectée, plus bas.
        </p>
      </div>

      <SectionCard
        title="Audit des métadonnées"
        description={`Généré le ${new Date(metadata.generatedAt).toLocaleString("fr-FR")} depuis les fichiers du site`}
        icon={<Search className="size-5" />}
        action={
          <div className="flex flex-wrap gap-1">
            {SEO_FILTERS.map((entry) => (
              <button
                key={entry.key}
                type="button"
                onClick={() => setFilter(entry.key)}
                className={cn(
                  "rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                  filter === entry.key
                    ? "border-green-600/30 bg-green-50 text-green-800"
                    : "border-border text-muted-foreground hover:bg-muted"
                )}
              >
                {entry.label}
              </button>
            ))}
          </div>
        }
      >
        <DataTable
          columns={seoPageColumns()}
          rows={filteredPages}
          keyOf={(page) => page.route}
          empty={
            <EmptyPanel
              title="Aucune page dans ce filtre"
              description="Toutes les pages publiques respectent ce critère, ou aucune page ne correspond."
              icon={<Search className="size-5" />}
              compact
            />
          }
        />
      </SectionCard>

      {(metadata.duplicates.titles.length > 0 ||
        metadata.duplicates.descriptions.length > 0) && (
        <SectionCard
          title="Métadonnées dupliquées"
          description="Plusieurs pages partagent le même titre ou la même description"
          icon={<Link2 className="size-5" />}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Titres identiques
              </p>
              {metadata.duplicates.titles.length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucun doublon de titre.</p>
              ) : (
                <ul className="space-y-2">
                  {metadata.duplicates.titles.map((group) => (
                    <li key={group.value} className="rounded-lg border border-border p-2 text-xs">
                      <p className="line-clamp-2 font-medium">{group.value}</p>
                      <p className="mt-1 text-muted-foreground">{group.routes.join(" · ")}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Descriptions identiques
              </p>
              {metadata.duplicates.descriptions.length === 0 ? (
                <p className="text-xs text-muted-foreground">Aucun doublon de description.</p>
              ) : (
                <ul className="space-y-2">
                  {metadata.duplicates.descriptions.map((group) => (
                    <li key={group.value} className="rounded-lg border border-border p-2 text-xs">
                      <p className="line-clamp-2 font-medium">{group.value}</p>
                      <p className="mt-1 text-muted-foreground">{group.routes.join(" · ")}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="Performance Google Search Console"
        description="Données officielles Google, distinctes de l'analyse technique ci-dessus"
        icon={<TrendingUp className="size-5" />}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={testConnection}
            disabled={testing}
          >
            <RefreshCw className={cn("mr-1.5 size-3.5", testing && "animate-spin")} />
            Vérifier la connexion
          </Button>
        }
      >
        {testResult && (
          <div className="mb-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            {testResult}
          </div>
        )}

        {!searchConsole ? (
          <EmptyPanel
            title="Search Console indisponible"
            description="Les performances Google n'ont pas pu être chargées."
            icon={<Globe2 className="size-5" />}
            compact
          />
        ) : searchConsole.status === "not_configured" ? (
          <div className="space-y-3">
            <EmptyPanel
              title="Google Search Console n'est pas encore connectée"
              description="Aucune donnée Google n'est affichée tant que l'intégration n'est pas configurée : les impressions, clics, CTR et positions ne sont jamais simulés."
              icon={<Globe2 className="size-6" />}
            />
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs font-semibold">Variables d'environnement à renseigner</p>
              <ul className="mt-2 space-y-1 font-mono text-[11px] text-muted-foreground">
                <li>GOOGLE_SEARCH_CONSOLE_SITE_URL</li>
                <li>GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN</li>
                <li>GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET</li>
                <li className="pt-1 font-sans">
                  ou GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON
                </li>
              </ul>
              {searchConsole.config.missing.length > 0 && (
                <p className="mt-2 text-[11px] text-amber-700">
                  Manquant : {searchConsole.config.missing.join(", ")}
                </p>
              )}
              <p className="mt-2 text-[11px] text-muted-foreground">
                Le jeton doit disposer du scope <code>webmasters.readonly</code> et la propriété
                doit être vérifiée dans Search Console. Aucun secret n'est jamais envoyé au
                navigateur.
              </p>
            </div>
          </div>
        ) : searchConsole.status === "error" ? (
          <ErrorPanel message={`Search Console : ${searchConsole.message}`} onRetry={onRetry} />
        ) : (
          <div className="space-y-4">
            <div className="admin-grid admin-grid--4">
              <MiniKpi label="Clics" value={formatNumber(searchConsole.data.totals.clicks)} />
              <MiniKpi
                label="Impressions"
                value={formatNumber(searchConsole.data.totals.impressions)}
              />
              <MiniKpi label="CTR" value={formatPercent(searchConsole.data.totals.ctr)} />
              <MiniKpi
                label="Position moyenne"
                value={searchConsole.data.totals.position.toFixed(1).replace(".", ",")}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Données Google du {searchConsole.data.from} au {searchConsole.data.to} (décalage de
              consolidation de 2–3 jours). Propriété : {searchConsole.data.siteUrl}.
            </p>
            <SeoDailyChart data={searchConsole.data.daily} />
            <div className="grid gap-4 lg:grid-cols-2">
              <GscTable
                title="Requêtes"
                rows={searchConsole.data.queries.map((row) => ({
                  key: row.query,
                  label: row.query,
                  clicks: row.clicks,
                  impressions: row.impressions,
                  position: row.position,
                }))}
              />
              <GscTable
                title="Pages"
                rows={searchConsole.data.pages.map((row) => ({
                  key: row.page,
                  label: row.page,
                  clicks: row.clicks,
                  impressions: row.impressions,
                  position: row.position,
                }))}
              />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <BarList
                rows={searchConsole.data.countries.map((row) => ({
                  key: row.country,
                  label: row.country,
                  value: row.clicks,
                }))}
                valueLabel="clics"
              />
              <BarList
                rows={searchConsole.data.devices.map((row) => ({
                  key: row.device,
                  label: row.device,
                  value: row.clicks,
                }))}
                valueLabel="clics"
              />
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function MiniKpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  )
}

function GscTable({
  title,
  rows,
}: {
  title: string
  rows: Array<{
    key: string
    label: string
    clicks: number
    impressions: number
    position: number
  }>
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <DataTable
        columns={[
          {
            key: "label",
            header: title === "Requêtes" ? "Requête" : "Page",
            render: (row) => (
              <span className="block max-w-[16rem] truncate text-xs">{row.label}</span>
            ),
          },
          {
            key: "clicks",
            header: "Clics",
            className: "text-right tabular-nums",
            render: (row) => formatNumber(row.clicks),
          },
          {
            key: "impressions",
            header: "Impr.",
            className: "text-right tabular-nums",
            render: (row) => formatNumber(row.impressions),
          },
          {
            key: "position",
            header: "Pos.",
            className: "text-right tabular-nums",
            render: (row) => row.position.toFixed(1).replace(".", ","),
          },
        ]}
        rows={rows}
        keyOf={(row) => row.key}
        empty={
          <p className="text-xs text-muted-foreground">Aucune donnée sur la période.</p>
        }
      />
    </div>
  )
}

/* --------------------------------- GÉOGRAPHIE -------------------------------- */

export function GeographyTab({ data, loading, error, onRetry }: TabProps<GeographyResponse>) {
  if (error) return <ErrorPanel message={error} onRetry={onRetry} />
  if (!data) return <LoadingGrid count={4} />

  const cameroon = data.countries.find((row) => row.label === "Cameroun")
  const deviceTotal = data.devices.reduce((sum, row) => sum + row.visitors, 0)

  const countryColumns = breakdownColumns("Pays")
  const regionColumns = breakdownColumns("Région")
  const techLabel = (header: string) => breakdownColumns(header)

  return (
    <div className="space-y-4">
      <div className={cn("admin-grid admin-grid--4", loading && "opacity-60")}>
        <KpiCard
          title="Visiteurs géolocalisés"
          value={formatNumber(data.visitors)}
          icon={<Globe2 className="size-5" />}
          iconColor="green"
          hint="sessions sur la période"
        />
        <KpiCard
          title="Cameroun"
          value={cameroon ? formatPercent(cameroon.share) : "—"}
          icon={<MapPin className="size-5" />}
          iconColor="emerald"
          hint={`${formatNumber(cameroon?.visitors ?? 0)} visiteurs`}
          badge={{ label: "Marché principal", variant: "success" }}
        />
        <KpiCard
          title="Pays représentés"
          value={formatNumber(data.countries.length)}
          icon={<Globe2 className="size-5" />}
          iconColor="blue"
          hint="selon la langue du navigateur"
        />
        <KpiCard
          title="Appareils identifiés"
          value={formatNumber(deviceTotal)}
          icon={<Monitor className="size-5" />}
          iconColor="purple"
          hint="mobile, tablette, ordinateur"
        />
      </div>

      <div className="admin-alert admin-alert--info flex items-start gap-2">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        <p className="text-xs leading-relaxed">
          <span className="font-medium">Géographie approximative, sans adresse IP.</span>{" "}
          La zone est déduite de la langue préférée du navigateur (par exemple <code>fr-CM</code>).
          Aucune position précise n'est collectée ni stockée, conformément au principe de
          minimisation des données. La ville n'est pas disponible à ce niveau de granularité.
        </p>
      </div>

      {!data.hasData ? (
        <EmptyPanel
          title="Aucune donnée géographique"
          description="Les répartitions par pays, région et appareil apparaîtront dès les premières visites consenties."
          icon={<Globe2 className="size-6" />}
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard
              title="Visiteurs par pays"
              description="Répartition géographique approximative"
              icon={<Globe2 className="size-5" />}
            >
              <BreakdownPie data={data.countries} />
              <div className="mt-2 border-t border-border pt-3">
                <DataTable
                  columns={countryColumns}
                  rows={data.countries}
                  keyOf={(row) => row.key}
                  empty={<p className="text-xs text-muted-foreground">Aucun pays identifié.</p>}
                />
              </div>
            </SectionCard>

            <SectionCard
              title="Répartition par région"
              description="Regroupement des pays par zone"
              icon={<MapPin className="size-5" />}
            >
              <DataTable
                columns={regionColumns}
                rows={data.regions}
                keyOf={(row) => row.key}
                empty={<p className="text-xs text-muted-foreground">Aucune région identifiée.</p>}
              />
            </SectionCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <SectionCard
              title="Appareils"
              description="Mobile, tablette, ordinateur"
              icon={<Smartphone className="size-5" />}
            >
              <BreakdownPie data={data.devices} />
              <div className="mt-2 border-t border-border pt-3">
                <DataTable
                  columns={breakdownColumns("Appareil")}
                  rows={data.devices}
                  keyOf={(row) => row.key}
                  empty={<p className="text-xs text-muted-foreground">Aucun appareil identifié.</p>}
                />
              </div>
            </SectionCard>
            <SectionCard
              title="Navigateurs"
              description="Navigateur déclaré par le visiteur"
              icon={<Monitor className="size-5" />}
            >
              <DataTable
                columns={techLabel("Navigateur")}
                rows={data.browsers}
                keyOf={(row) => row.key}
                empty={<p className="text-xs text-muted-foreground">Aucun navigateur identifié.</p>}
              />
            </SectionCard>
            <SectionCard
              title="Systèmes d'exploitation"
              description="Système déclaré par le visiteur"
              icon={<Tablet className="size-5" />}
            >
              <DataTable
                columns={techLabel("Système")}
                rows={data.operatingSystems}
                keyOf={(row) => row.key}
                empty={<p className="text-xs text-muted-foreground">Aucun système identifié.</p>}
              />
            </SectionCard>
          </div>
        </>
      )}
    </div>
  )
}

function breakdownColumns(header: string) {
  return [
    {
      key: "label",
      header,
      render: (row: BreakdownRow) => (
        <span className="block max-w-[14rem] truncate text-xs font-medium">{row.label}</span>
      ),
    },
    {
      key: "visitors",
      header: "Visiteurs",
      className: "text-right tabular-nums",
      render: (row: BreakdownRow) => formatNumber(row.visitors),
    },
    {
      key: "share",
      header: "Part",
      className: "text-right tabular-nums",
      render: (row: BreakdownRow) => formatPercent(row.share),
    },
  ]
}

/* -------------------------------- ACQUISITION -------------------------------- */

export function AcquisitionTab({ data, loading, error, onRetry }: TabProps<AcquisitionResponse>) {
  if (error) return <ErrorPanel message={error} onRetry={onRetry} />
  if (!data) return <LoadingGrid count={4} />

  const publicite = data.publicite

  return (
    <div className="space-y-4">
      <div className={cn("grid gap-4 lg:grid-cols-3", loading && "opacity-60")}>
        <SectionCard
          title="Canaux d'acquisition"
          description="Source de la première visite de chaque session"
          icon={<Globe2 className="size-5" />}
        >
          <SourcePie data={data.sources} />
          <div className="mt-2 border-t border-border pt-3">
            <BarList
              rows={data.sources.map((source) => ({
                key: source.source,
                label: source.label,
                value: source.visitors,
              }))}
            />
          </div>
        </SectionCard>

        <SectionCard
          title="Paramètres UTM"
          description="Campagnes identifiées dans les liens entrants"
          icon={<Link2 className="size-5" />}
          className="lg:col-span-2"
        >
          <DataTable
            columns={[
              {
                key: "source",
                header: "Source",
                render: (row) => <span className="text-xs font-medium">{row.source}</span>,
              },
              {
                key: "medium",
                header: "Support",
                render: (row) => <span className="text-xs">{row.medium}</span>,
              },
              {
                key: "campaign",
                header: "Campagne",
                render: (row) => (
                  <span className="block max-w-[12rem] truncate text-xs">{row.campaign}</span>
                ),
              },
              {
                key: "sessions",
                header: "Sessions",
                className: "text-right tabular-nums",
                render: (row) => formatNumber(row.sessions),
              },
            ]}
            rows={data.utm}
            keyOf={(row) => `${row.source}|${row.medium}|${row.campaign}`}
            empty={
              <EmptyPanel
                title="Aucune campagne UTM détectée"
                description="Ajoutez des paramètres utm_source, utm_medium et utm_campaign à vos liens marketing pour suivre précisément l'origine du trafic."
                icon={<Link2 className="size-5" />}
                compact
              />
            }
          />
        </SectionCard>
      </div>

      {publicite ? (
        <>
          <div className="admin-grid admin-grid--4">
            <MiniKpi label="Impressions publicitaires" value={formatNumber(publicite.totals.impressions)} />
            <MiniKpi label="Clics" value={formatNumber(publicite.totals.clicks)} />
            <MiniKpi label="CTR" value={formatPercent(publicite.totals.ctr)} />
            <MiniKpi
              label="Conversions"
              value={`${formatNumber(publicite.totals.conversions)} · ${formatPercent(publicite.totals.conversionRate)}`}
            />
          </div>

          <SectionCard
            title="Performance publicitaire"
            description="Annonces actives et résultats mesurés sur la période"
            icon={<Target className="size-5" />}
          >
            <DataTable
              columns={[
                {
                  key: "title",
                  header: "Annonce",
                  render: (row) => (
                    <div className="min-w-0 max-w-[18rem]">
                      <p className="truncate text-sm font-medium">{row.title}</p>
                      <p className="text-[11px] text-muted-foreground">{row.slot}</p>
                    </div>
                  ),
                },
                {
                  key: "impressions",
                  header: "Impressions",
                  className: "text-right tabular-nums",
                  render: (row) => formatNumber(row.impressions),
                },
                {
                  key: "clicks",
                  header: "Clics",
                  className: "text-right tabular-nums",
                  render: (row) => formatNumber(row.clicks),
                },
                {
                  key: "ctr",
                  header: "CTR",
                  className: "text-right tabular-nums",
                  render: (row) => formatPercent(row.ctr),
                },
                {
                  key: "conversions",
                  header: "Conversions",
                  className: "text-right tabular-nums",
                  render: (row) => formatNumber(row.conversions),
                },
              ]}
              rows={publicite.byAd}
              keyOf={(row) => row.id}
              empty={
                <EmptyPanel
                  title="Aucune annonce mesurée"
                  description="Les performances apparaîtront après diffusion d'annonces."
                  icon={<Target className="size-5" />}
                  compact
                />
              }
            />
          </SectionCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard
              title="Clics par source"
              description="Origine des clics publicitaires"
              icon={<MousePointer className="size-5" />}
            >
              <BarList
                rows={publicite.bySource.map((row) => ({
                  key: row.source,
                  label: row.label,
                  value: row.clicks,
                }))}
                valueLabel="clics"
              />
            </SectionCard>
            <SectionCard
              title="Conversions publicitaires"
              description="Actions attribuées aux annonces"
              icon={<Percent className="size-5" />}
            >
              <BarList
                rows={publicite.byConversion.map((row) => ({
                  key: row.type,
                  label: row.label,
                  value: row.count,
                }))}
                valueLabel="conversions"
              />
            </SectionCard>
          </div>
        </>
      ) : (
        <SectionCard
          title="Performance publicitaire"
          description="Données indisponibles"
          icon={<Target className="size-5" />}
        >
          <EmptyPanel
            title="Aucune donnée publicitaire"
            description="Les statistiques d'annonces ne sont pas disponibles sur cette période, ou le module publicitaire n'est pas encore utilisé."
            icon={<Target className="size-6" />}
          />
        </SectionCard>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="Sessions par canal"
          description="Volume de sessions attribué à chaque source"
          icon={<Users className="size-5" />}
        >
          <DataTable
            columns={[
              {
                key: "channel",
                header: "Canal",
                render: (row) => <span className="text-xs font-medium">{row.label}</span>,
              },
              {
                key: "sessions",
                header: "Sessions",
                className: "text-right tabular-nums",
                render: (row) => formatNumber(row.visitors),
              },
            ]}
            rows={data.sources}
            keyOf={(row) => row.source}
            empty={<p className="text-xs text-muted-foreground">Aucune session.</p>}
          />
        </SectionCard>
        <SectionCard
          title="Trafic non identifié"
          description="Sessions sans referrer ni paramètre UTM exploitable"
          icon={<AlertTriangle className="size-5" />}
        >
          <p className="text-sm text-muted-foreground">
            {formatNumber(
              data.sources.find((source) => source.source === "unknown")?.visitors ?? 0
            )}{" "}
            session(s) non identifiée(s). Ce volume correspond aux navigateurs qui masquent
            volontairement le referrer (réglages de confidentialité, applications mobiles).
          </p>
        </SectionCard>
      </div>
    </div>
  )
}
