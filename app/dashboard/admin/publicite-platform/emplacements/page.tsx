"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { MapPin, RefreshCw, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getSlotInfo } from "@/lib/publicite-config";

interface AdSlot {
  id: string;
  label: string;
  description: string | null;
  formatConfig: {
    presentation?: string;
    ratio?: string;
    columns?: number;
  } | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SlotsResponse {
  slots: AdSlot[];
}

type FetchState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

function emptyState<T>(): FetchState<T> {
  return { data: null, loading: true, error: null };
}

export default function EmplacementsPage() {
  const [slotsState, setSlotsState] = useState<FetchState<AdSlot[]>>(
    emptyState()
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const cache = useRef(new Map<string, unknown>());

  const fetchSlots = useCallback(() => {
    const cacheKey = "/api/admin/publicite/slots";
    const cached = cache.current.get(cacheKey);
    if (cached && refreshKey === 0) {
      const data = cached as SlotsResponse;
      setSlotsState({ data: data.slots, loading: false, error: null });
      return;
    }

    const controller = new AbortController();
    setSlotsState((current) => ({
      data: current.data,
      loading: true,
      error: null,
    }));

    fetch("/api/admin/publicite/slots", {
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
        const payload = (await response.json()) as SlotsResponse;
        cache.current.set(cacheKey, payload);
        setSlotsState({ data: payload.slots, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSlotsState((current) => ({
          data: current.data,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Impossible de charger les emplacements",
        }));
      });

    return () => controller.abort();
  }, [refreshKey]);

  useEffect(() => {
    return fetchSlots();
  }, [fetchSlots]);

  const refresh = useCallback(() => {
    cache.current.clear();
    setRefreshKey((value) => value + 1);
  }, []);

  if (slotsState.loading && !slotsState.data) {
    return (
      <Card className="h-96 flex flex-col items-center justify-center">
        <CardContent className="flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chargement…</p>
        </CardContent>
      </Card>
    );
  }

  if (slotsState.error && !slotsState.data) {
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <AlertCircle className="size-4 text-destructive" aria-hidden />
          <p className="text-sm text-destructive">{slotsState.error}</p>
          <Button variant="outline" size="sm" onClick={refresh}>
            Réessayer
          </Button>
        </CardContent>
      </Card>
    );
  }

  const slots = slotsState.data!;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Emplacements publicitaires</h1>
          <p className="text-sm text-muted-foreground">
            Registre central des emplacements et de leurs campagnes associées
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={slotsState.loading}
            aria-label="Actualiser"
          >
            <RefreshCw className={cn("size-4", slotsState.loading && "animate-spin")} />
            <span className="ml-2 hidden sm:inline">Actualiser</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {slots.map((slot) => {
          return (
            <Card key={slot.id} className="p-5">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 size-10 rounded bg-primary/10 flex items-center justify-center">
                  <MapPin className="size-5 text-primary" aria-hidden />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-foreground">
                    {slot.id}
                  </h3>
                  <p className="text-sm text-foreground/80">{slot.label}</p>
                  {slot.description && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {slot.description}
                    </p>
                  )}
                </div>
                <span
                  className={cn(
                    "inline-flex items-center rounded px-2 py-1 text-xs font-medium",
                    slot.isActive
                      ? "bg-success/15 text-success"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {slot.isActive ? "Actif" : "Inactif"}
                </span>
              </div>

              {(() => {
                const info = getSlotInfo(slot.id);
                return (
                  <dl className="mt-4 pt-4 border-t border-border grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Format</dt>
                      <dd className="font-medium capitalize">
                        {info.format}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Dimensions</dt>
                      <dd className="font-medium">
                        {info.recommended.width} × {info.recommended.height} px
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Ratio</dt>
                      <dd className="font-medium">
                        {info.recommended.ratio}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Surface</dt>
                      <dd className="font-medium capitalize">
                        {info.surface}
                      </dd>
                    </div>
                  </dl>
                );
              })()}
            </Card>
          );
        })}
      </div>

      <p className="text-sm text-muted-foreground">
        Les données proviennent du registre central des emplacements
        ({slots.length} configurés). Un emplacement sans campagne éligible
        n&apos;affiche rien c&ocirc;t&eacute; public.
      </p>
    </section>
  );
}
