import Link from "next/link"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
} from "@/components/ui/table"
import { StatKpi } from "@/components/publicite/StatKpi"
import { getAdminStats } from "@/lib/publicite-admin"
import { getSlotInfo } from "@/lib/publicite-config"
import {
  TrendingUp,
  Loader2,
  Calendar,
  Pause,
  X,
  MessageCircle,
  MousePointerClick,
  Percent,
} from "lucide-react"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const RANGES = [
  { value: "7d", label: "7 jours" },
  { value: "30d", label: "30 jours" },
  { value: "90d", label: "90 jours" },
] as const

type Stats = Awaited<ReturnType<typeof getAdminStats>>

export default async function StatistiquesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; campagne?: string }>
}) {
  const params = await searchParams
  const rangeParam = params.range ?? "30d"

  let stats: Stats | null = null
  let loadError: string | null = null
  try {
    stats = await getAdminStats(rangeParam)
  } catch (err) {
    console.error("[publicite-platform/statistiques] Erreur chargement:", err)
    loadError =
      "Impossible de charger les statistiques publicitaires pour le moment."
  }

  const selectedCampaign = params.campagne
    ? stats?.campaigns.find((c) => c.id === params.campagne) ?? null
    : null

  const kpis = stats
    ? [
        {
          titre: "Campagnes totales",
          nombre: stats.totals.campaigns,
          icône: TrendingUp,
          couleur: "primary" as const,
        },
        {
          titre: "En cours",
          nombre: stats.totals.active,
          icône: Loader2,
          couleur: "success" as const,
        },
        {
          titre: "Programmées",
          nombre: stats.totals.scheduled,
          icône: Calendar,
          couleur: "info" as const,
        },
        {
          titre: "Suspendues",
          nombre: stats.totals.suspended,
          icône: Pause,
          couleur: "warning" as const,
        },
        {
          titre: "Terminées",
          nombre: stats.totals.expired,
          icône: X,
          couleur: "destructive" as const,
        },
        {
          titre: "Brouillons",
          nombre: stats.totals.draft,
          icône: Calendar,
          couleur: "primary" as const,
        },
      ]
    : []

  return (
    <section className="p-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">
            Statistiques publicitaires
          </h1>
          <p className="text-sm text-muted-foreground">
            Impressions, clics et CTR par campagne et par emplacement — données
            réelles issues de <code>publicite_event</code>
          </p>
        </div>
        <nav className="flex items-center gap-1" aria-label="Période">
          {RANGES.map((r) => {
            const active = (stats?.range ?? rangeParam) === r.value
            const query = new URLSearchParams()
            query.set("range", r.value)
            if (params.campagne) query.set("campagne", params.campagne)
            return (
              <Link
                key={r.value}
                href={`/dashboard/admin/publicite-platform/statistiques?${query.toString()}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted"
                )}
              >
                {r.label}
              </Link>
            )
          })}
        </nav>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {loadError}
        </div>
      ) : null}

      {selectedCampaign ? (
        <Card className="border-primary/40 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Campagne sélectionnée : {selectedCampaign.id.slice(0, 8)}…
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Impressions</p>
              <p className="text-2xl font-bold tabular-nums">
                {selectedCampaign.impressions}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Clics</p>
              <p className="text-2xl font-bold tabular-nums">
                {selectedCampaign.clicks}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">CTR</p>
              <p className="text-2xl font-bold tabular-nums">
                {selectedCampaign.ctr.toFixed(2)} %
              </p>
            </div>
          </CardContent>
        </Card>
      ) : params.campagne && stats ? (
        <p className="text-sm text-muted-foreground">
          La campagne demandée est introuvable.
        </p>
      ) : null}

      {stats ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {kpis.map((kpi) => (
              <StatKpi
                key={kpi.titre}
                titre={kpi.titre}
                nombre={kpi.nombre}
                icône={kpi.icône}
                couleur={kpi.couleur}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatKpi
              titre={`Impressions (${stats.days} j)`}
              nombre={stats.totals.impressions}
              icône={MessageCircle}
              couleur="info"
            />
            <StatKpi
              titre={`Clics (${stats.days} j)`}
              nombre={stats.totals.clicks}
              icône={MousePointerClick}
              couleur="success"
            />
            <StatKpi
              titre="CTR global"
              nombre={Math.round(stats.totals.ctr * 100) / 100}
              icône={Percent}
              couleur="primary"
              description="Clics / impressions en %"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Statistiques par emplacement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Emplacement</TableHead>
                      <TableHead className="text-right">Impressions</TableHead>
                      <TableHead className="text-right">Clics</TableHead>
                      <TableHead className="text-right">CTR</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.bySlot.map((slot) => (
                      <TableRow key={slot.slotId}>
                        <TableCell>
                          <div className="font-medium">{slot.slotId}</div>
                          <div className="text-xs text-muted-foreground">
                            {slot.label}
                          </div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {slot.impressions}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {slot.clicks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {slot.ctr.toFixed(2)} %
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Performances par campagne
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Campagne</TableHead>
                      <TableHead>Emplacements</TableHead>
                      <TableHead className="text-right">Impressions</TableHead>
                      <TableHead className="text-right">Clics</TableHead>
                      <TableHead className="text-right">CTR</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.campaigns.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="text-center text-sm text-muted-foreground"
                        >
                          Aucune campagne enregistrée.
                        </TableCell>
                      </TableRow>
                    ) : (
                      stats.campaigns.map((camp) => (
                        <TableRow
                          key={camp.id}
                          className={cn(
                            params.campagne === camp.id && "bg-primary/5"
                          )}
                        >
                          <TableCell>
                            <Link
                              href={`/dashboard/admin/publicite-platform/campagnes/${encodeURIComponent(camp.id)}/modifier`}
                              className="font-medium text-primary hover:underline"
                            >
                              {camp.id.slice(0, 8)}…
                            </Link>
                            <div className="text-xs text-muted-foreground">
                              {camp.status}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {camp.slotIds.map((slotId) => (
                                <span
                                  key={slotId}
                                  title={getSlotInfo(slotId).label}
                                  className="rounded border border-border px-1.5 py-0.5 text-[11px]"
                                >
                                  {slotId}
                                </span>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {camp.impressions}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {camp.clicks}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {camp.ctr.toFixed(2)} %
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </section>
  )
}
