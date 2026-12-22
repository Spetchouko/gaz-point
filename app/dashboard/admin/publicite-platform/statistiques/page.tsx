"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from "@/components/ui/table";
import { StatKpi } from "@/components/publicite/StatKpi";
import {
  TrendingUp,
  Loader2,
  Calendar,
  Pause,
  X,
  MessageCircle,
  MousePointerClick,
  Percent,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const RANGES = [
  { value: "7d", label: "7 jours" },
  { value: "30d", label: "30 jours" },
  { value: "90d", label: "90 jours" },
] as const;

interface SlotStat {
  slotId: string;
  label: string;
  impressions: number;
  clicks: number;
  ctr: number;
}

interface CampaignStat {
  id: string;
  image: string | null;
  mediaType: string;
  linkUrl: string | null;
  slotIds: string[];
  startAt: string | null;
  endAt: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  impressions: number;
  clicks: number;
  ctr: number;
}

interface StatsResponse {
  range: string;
  from: string;
  to: string;
  totals: {
    impressions: number;
    clicks: number;
    ctr: number;
    campaigns: number;
  };
  campaigns: CampaignStat[];
  bySlot: SlotStat[];
}

type FetchState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

function emptyState<T>(): FetchState<T> {
  return { data: null, loading: true, error: null };
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function StatistiquesPage() {
  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const [statsState, setStatsState] = useState<FetchState<StatsResponse>>(
    emptyState()
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const cache = useRef(new Map<string, unknown>());

  const fetchStats = useCallback(() => {
    const params = new URLSearchParams();
    params.set("range", range);
    const cacheKey = `/api/admin/publicite/statistiques?${params.toString()}`;
    const cached = cache.current.get(cacheKey);
    if (cached && refreshKey === 0) {
      const data = cached as StatsResponse;
      setStatsState({ data, loading: false, error: null });
      return;
    }

    const controller = new AbortController();
    setStatsState((current) => ({
      data: current.data,
      loading: true,
      error: null,
    }));

    fetch(`/api/admin/publicite/statistiques?${params.toString()}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(
            payload?.error ?? `Erreur ${response.status} lors du chargement`
          );
        }
        const payload = (await response.json()) as StatsResponse;
        cache.current.set(cacheKey, payload);
        setStatsState({ data: payload, loading: false, error: null });
        setLastUpdated(new Date());
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setStatsState((current) => ({
          data: current.data,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Impossible de charger les statistiques",
        }));
      });

    return () => controller.abort();
  }, [range, refreshKey]);

  useEffect(() => {
    return fetchStats();
  }, [fetchStats]);

  const refresh = useCallback(() => {
    cache.current.clear();
    setRefreshKey((value) => value + 1);
  }, []);

  if (statsState.loading && !statsState.data) {
    return (
      <Card className="h-96 flex flex-col items-center justify-center">
        <CardContent className="flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chargement…</p>
        </CardContent>
      </Card>
    );
  }

  if (statsState.error && !statsState.data) {
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <AlertCircle className="size-4 text-destructive" aria-hidden />
          <p className="text-sm text-destructive">{statsState.error}</p>
          <Button variant="outline" size="sm" onClick={refresh}>
            Réessayer
          </Button>
        </CardContent>
      </Card>
    );
  }

  const stats = statsState.data!;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Statistiques publicitaires</h1>
          <p className="text-sm text-muted-foreground">
            Impressions, clics et CTR par campagne et par emplacement — données
            réelles issues de <code>publicite_event</code>
          </p>
        </div>
        <nav className="flex items-center gap-1" aria-label="Période">
          {RANGES.map((r) => {
            const active = range === r.value;
            return (
              <button
                key={r.value}
                type="button"
                onClick={() => setRange(r.value as "7d" | "30d" | "90d")}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted"
                )}
              >
                {r.label}
              </button>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={statsState.loading}
            aria-label="Actualiser"
          >
            <RefreshCw className={cn("size-4", statsState.loading && "animate-spin")} />
            <span className="ml-2 hidden sm:inline">Actualiser</span>
          </Button>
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

      {stats.totals.campaigns > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <StatKpi
            titre="Campagnes totales"
            nombre={stats.totals.campaigns}
            icône={TrendingUp}
            couleur="primary"
          />
          <StatKpi
            titre={`Impressions (${range === "7d" ? "7 j" : range === "30d" ? "30 j" : "90 j"})`}
            nombre={stats.totals.impressions}
            icône={MessageCircle}
            couleur="info"
          />
          <StatKpi
            titre={`Clics (${range === "7d" ? "7 j" : range === "30d" ? "30 j" : "90 j"})`}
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
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Statistiques par emplacement</CardTitle>
        </CardHeader>
        <CardContent>
          {stats.bySlot.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Aucune donnée d'emplacement pour le moment.
            </div>
          ) : (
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
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Performances par campagne</CardTitle>
        </CardHeader>
        <CardContent>
          {stats.campaigns.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Aucune campagne enregistrée.
            </div>
          ) : (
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
                  {stats.campaigns.map((camp) => (
                    <TableRow key={camp.id}>
                      <TableCell>
                        <div className="font-medium text-muted-foreground">
                          {camp.id.slice(0, 8)}…
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {camp.status}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {camp.slotIds.map((slotId) => (
                            <span
                              key={slotId}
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
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
