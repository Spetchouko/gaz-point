"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Film, Image as ImageIcon, Plus, RefreshCw, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MediaUsage {
  url: string;
  kind: "image" | "video";
  campaigns: number;
  slots: string[];
}

interface MediaResponse {
  media: MediaUsage[];
}

type FetchState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

function emptyState<T>(): FetchState<T> {
  return { data: null, loading: true, error: null };
}

function shortName(url: string): string {
  try {
    const clean = url.split("?")[0];
    const last = clean.split("/").filter(Boolean).pop();
    if (!last) return url.slice(0, 40);
    return decodeURIComponent(last);
  } catch {
    return url.slice(0, 40);
  }
}

export default function MediasPage() {
  const [mediaState, setMediaState] = useState<FetchState<MediaUsage[]>>(
    emptyState()
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const cache = useRef(new Map<string, unknown>());

  const fetchMedia = useCallback(() => {
    const cacheKey = "/api/admin/publicite/media";
    const cached = cache.current.get(cacheKey);
    if (cached && refreshKey === 0) {
      const data = cached as MediaResponse;
      setMediaState({ data: data.media, loading: false, error: null });
      return;
    }

    const controller = new AbortController();
    setMediaState((current) => ({
      data: current.data,
      loading: true,
      error: null,
    }));

    fetch("/api/admin/publicite/media", {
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
        const payload = (await response.json()) as MediaResponse;
        cache.current.set(cacheKey, payload);
        setMediaState({ data: payload.media, loading: false, error: null });
        setLastUpdated(new Date());
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setMediaState((current) => ({
          data: current.data,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Impossible de charger les médias",
        }));
      });

    return () => controller.abort();
  }, [refreshKey]);

  useEffect(() => {
    return fetchMedia();
  }, [fetchMedia]);

  const refresh = useCallback(() => {
    cache.current.clear();
    setRefreshKey((value) => value + 1);
  }, []);

  if (mediaState.loading && !mediaState.data) {
    return (
      <Card className="h-96 flex flex-col items-center justify-center">
        <CardContent className="flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chargement…</p>
        </CardContent>
      </Card>
    );
  }

  if (mediaState.error && !mediaState.data) {
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <AlertCircle className="size-4 text-destructive" aria-hidden />
          <p className="text-sm text-destructive">{mediaState.error}</p>
          <Button variant="outline" size="sm" onClick={refresh}>
            Réessayer
          </Button>
        </CardContent>
      </Card>
    );
  }

  const media = mediaState.data!;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">Bibliothèque des médias</h1>
          <p className="text-sm text-muted-foreground">
            Visuels (images et vidéos) utilisés par les campagnes publicitaires.
          </p>
        </div>
        <Link
          href="/dashboard/admin/publicite-platform/campagnes/nouvelle"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Plus className="size-4" aria-hidden />
          Nouvelle campagne
        </Link>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={mediaState.loading}
          aria-label="Actualiser"
        >
          <RefreshCw className={cn("size-4", mediaState.loading && "animate-spin")} />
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

      {media.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ImageIcon className="size-6" aria-hidden />
            </div>
            <div>
              <p className="font-medium text-foreground">
                Aucun visuel pour le moment
              </p>
              <p className="text-sm text-muted-foreground">
                Créez une campagne pour importer une image ou une vidéo.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {media.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {media.map((item) => (
            <Card key={item.url} className="overflow-hidden">
              <div className="relative aspect-video w-full bg-muted/40">
                {item.kind === "video" ? (
                  <video
                    src={item.url}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-contain bg-black"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.url}
                    alt="Aperçu du visuel publicitaire"
                    className="h-full w-full object-contain"
                    loading="lazy"
                  />
                )}
              </div>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  {item.kind === "video" ? (
                    <Film className="size-4 shrink-0 text-primary" aria-hidden />
                  ) : (
                    <ImageIcon className="size-4 shrink-0 text-primary" aria-hidden />
                  )}
                  <span className="truncate" title={shortName(item.url)}>
                    {shortName(item.url)}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0 text-xs text-muted-foreground">
                <p>
                  {item.kind === "video" ? "Vidéo" : "Image"} ·{" "}
                  {item.campaigns} campagne{item.campaigns > 1 ? "s" : ""}
                </p>
                <div className="flex flex-wrap gap-1">
                  {item.slots.map((slotId) => (
                    <span
                      key={slotId}
                      className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px] text-foreground"
                    >
                      {slotId}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
    </section>
  );
}
