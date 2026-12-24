"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { StatKpi } from "@/components/publicite/StatKpi";
import {
  TrendingUp,
  Loader2,
  Calendar,
  Pause,
  X,
  MessageCircle,
  RefreshCw,
  MapPin,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PubliciteSummary {
  totalCampaigns: number;
  activeCampaigns: number;
  scheduledCampaigns: number;
  suspendedCampaigns: number;
  expiredCampaigns: number;
  draftCampaigns: number;
  totalSlots: number;
  activeSlots: number;
  totalImpressions: number;
  totalClicks: number;
  recentCampaigns: Array<{
    id: string;
    image: string | null;
    mediaType: string;
    linkUrl: string | null;
    slotIds: string[];
    status: string;
    startAt: string | null;
    endAt: string | null;
    createdAt: string;
  }>;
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

function statutLabel(status: string): string {
  const labels: Record<string, string> = {
    draft: "Brouillon",
    scheduled: "Programmée",
    active: "En cours",
    suspended: "Suspendue",
    expired: "Terminée",
  };
  return labels[status] ?? status;
}

export default function AccueilPage() {
  const [summaryState, setSummaryState] = useState<FetchState<PubliciteSummary>>(
    emptyState()
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const cache = useRef(new Map<string, unknown>());

  const fetchSummary = useCallback(() => {
    const cacheKey = "/api/admin/publicite/summary";
    const cached = cache.current.get(cacheKey);
    if (cached && refreshKey === 0) {
      const data = cached as PubliciteSummary;
      setSummaryState({ data, loading: false, error: null });
      return;
    }

    const controller = new AbortController();
    setSummaryState((current) => ({
      data: current.data,
      loading: true,
      error: null,
    }));

    fetch("/api/admin/publicite/summary", {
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
        const payload = (await response.json()) as PubliciteSummary;
        cache.current.set(cacheKey, payload);
        setSummaryState({ data: payload, loading: false, error: null });
        setLastUpdated(new Date());
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSummaryState((current) => ({
          data: current.data,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Impossible de charger le résumé publicitaire",
        }));
      });

    return () => controller.abort();
  }, [refreshKey]);

  useEffect(() => {
    return fetchSummary();
  }, [fetchSummary]);

  const refresh = useCallback(() => {
    cache.current.clear();
    setRefreshKey((value) => value + 1);
  }, []);

  const ctr = useMemo(() => {
    if (!summaryState.data) return 0;
    const { totalImpressions, totalClicks } = summaryState.data;
    return totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;
  }, [summaryState.data]);

  if (summaryState.loading && !summaryState.data) {
    return (
      <Card className="h-96 flex flex-col items-center justify-center">
        <CardContent className="flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chargement…</p>
        </CardContent>
      </Card>
    );
  }

  if (summaryState.error && !summaryState.data) {
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <AlertCircle className="size-4 text-destructive" aria-hidden />
          <p className="text-sm text-destructive">{summaryState.error}</p>
          <Button variant="outline" size="sm" onClick={refresh}>
            Réessayer
          </Button>
        </CardContent>
      </Card>
    );
  }

  const s = summaryState.data!;
  const statusCounts = [
    { label: "En cours", value: s.activeCampaigns, couleur: "success" as const },
    { label: "Programmées", value: s.scheduledCampaigns, couleur: "info" as const },
    { label: "Suspendues", value: s.suspendedCampaigns, couleur: "warning" as const },
    { label: "Terminées", value: s.expiredCampaigns, couleur: "destructive" as const },
    { label: "Brouillons", value: s.draftCampaigns, couleur: "primary" as const },
  ];

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Accueil publicitaire</h1>
          <p className="text-sm text-muted-foreground">
            Vue d'ensemble des campagnes et emplacements publicitaires
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={summaryState.loading}
            aria-label="Actualiser"
          >
            <RefreshCw className={cn("size-4", summaryState.loading && "animate-spin")} />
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatKpi
          titre="Campagnes totales"
          nombre={s.totalCampaigns}
          icône={TrendingUp}
          couleur="primary"
        />
        <StatKpi
          titre="Emplacements"
          nombre={s.totalSlots}
          icône={MapPin}
          couleur="info"
          description={`${s.activeSlots} actifs`}
        />
        <StatKpi
          titre="Impressions"
          nombre={s.totalImpressions}
          icône={MessageCircle}
          couleur="info"
        />
        <StatKpi
          titre="Clics"
          nombre={s.totalClicks}
          icône={TrendingUp}
          couleur="success"
          description={ctr > 0 ? `CTR ${ctr.toFixed(2)} %` : "CTR 0 %"}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {statusCounts.map((item) => (
          <StatKpi
            key={item.label}
            titre={item.label}
            nombre={item.value}
            icône={Loader2}
            couleur={item.couleur}
          />
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dernières campagnes</CardTitle>
          <CardDescription>
            Les 5 campagnes les plus récentes, avec leur statut et leurs dates
            de diffusion.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {s.recentCampaigns.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Aucune campagne enregistrée pour le moment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground border-b border-border">
                    <th className="pb-3 font-medium">Campagne</th>
                    <th className="pb-3 font-medium">Statut</th>
                    <th className="pb-3 font-medium">Emplacements</th>
                    <th className="pb-3 font-medium">Début</th>
                    <th className="pb-3 font-medium">Fin</th>
                    <th className="pb-3 font-medium text-right">Créée</th>
                  </tr>
                </thead>
                <tbody>
                  {s.recentCampaigns.map((camp) => (
                    <tr key={camp.id} className="border-b border-border/50">
                      <td className="py-3">
                        <span className="font-medium truncate max-w-[120px] block">
                          {camp.id.slice(0, 8)}…
                        </span>
                      </td>
                      <td className="py-3">
                        <span
                          className={cn(
                            "inline-flex items-center rounded px-2 py-1 text-xs font-medium",
                            camp.status === "active"
                              ? "bg-success/15 text-success"
                              : camp.status === "scheduled"
                              ? "bg-info/15 text-info"
                              : camp.status === "suspended"
                              ? "bg-warning/15 text-warning"
                              : camp.status === "expired"
                              ? "bg-destructive/15 text-destructive"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {statutLabel(camp.status)}
                        </span>
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-1">
                          {camp.slotIds.map((slotId) => (
                            <span
                              key={slotId}
                              className="rounded border border-border px-1.5 py-0.5 text-[10px] font-medium"
                            >
                              {slotId}
                            </span>
                          ))}
                          {camp.slotIds.length === 0 && (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3">{formatDate(camp.startAt)}</td>
                      <td className="py-3">{formatDate(camp.endAt)}</td>
                      <td className="py-3 text-right tabular-nums text-xs text-muted-foreground">
                        {formatDate(camp.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
