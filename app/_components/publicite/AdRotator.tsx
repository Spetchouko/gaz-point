"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AdSlotCampaign } from "@/lib/ad-delivery";

const AUTO_ROTATE_MS = 6000;

/**
 * Rotation automatique douce et accessible pour un groupe de publicités.
 *
 * - Une seule publicité : aucune rotation, aucun contrôle (rendu statique).
 * - Plusieurs publicités : rotation automatique toutes les 6 s, indicateurs
 *   discrets et navigation manuelle.
 * - Pause au survol, au focus clavier, au toucher/pointeur, quand l'onglet est
 *   masqué, et si l'utilisateur préfère moins de mouvement (rotation désactivée,
 *   navigation manuelle conservée).
 */
export function AdRotator({
  ads,
  renderPage,
  className,
  indicatorClassName,
  controlsClassName,
}: {
  ads: AdSlotCampaign[];
  renderPage: (pageAds: AdSlotCampaign[], pageIndex: number) => React.ReactNode;
  className?: string;
  indicatorClassName?: string;
  controlsClassName?: string;
}) {
  const pages = ads;
  const pageCount = pages.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [documentHidden, setDocumentHidden] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const interactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const safeIndex = pageCount > 0 ? Math.min(index, pageCount - 1) : 0;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setDocumentHidden(document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(
    () => () => {
      if (interactionTimer.current) clearTimeout(interactionTimer.current);
    },
    []
  );

  const goTo = useCallback(
    (next: number) => {
      if (pageCount <= 1) return;
      setIndex(((next % pageCount) + pageCount) % pageCount);
    },
    [pageCount]
  );

  const markInteraction = useCallback(() => {
    setPaused(true);
    if (interactionTimer.current) clearTimeout(interactionTimer.current);
    interactionTimer.current = setTimeout(() => setPaused(false), AUTO_ROTATE_MS);
  }, []);

  const handleManual = useCallback(
    (next: number) => {
      markInteraction();
      goTo(next);
    },
    [goTo, markInteraction]
  );

  const shouldRotate =
    pageCount > 1 && !paused && !reducedMotion && !documentHidden;

  useEffect(() => {
    if (!shouldRotate) return;
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % pageCount);
    }, AUTO_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [shouldRotate, pageCount]);

  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);
  const onFocusCapture = useCallback(() => setPaused(true), []);
  const onBlurCapture = useCallback((event: React.FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setPaused(false);
    }
  }, []);

  if (pageCount === 0) return null;

  const isStatic = pageCount === 1;

  return (
    <div
      ref={containerRef}
      className={cn("relative w-full", className)}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onPointerDown={markInteraction}
      onTouchStart={markInteraction}
      onFocusCapture={onFocusCapture}
      onBlurCapture={onBlurCapture}
      aria-roledescription={isStatic ? undefined : "carrousel publicitaire"}
    >
      <div aria-live={isStatic ? undefined : "polite"} className="w-full">
        {renderPage(pages, safeIndex)}
      </div>

      {!isStatic ? (
        <>
          <button
            type="button"
            onClick={() => handleManual(safeIndex - 1)}
            aria-label="Publicité précédente"
            className={cn(
              "absolute left-2 top-1/2 z-20 -translate-y-1/2 inline-flex size-9 items-center justify-center rounded-full border border-border/60 bg-background/85 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              controlsClassName
            )}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => handleManual(safeIndex + 1)}
            aria-label="Publicité suivante"
            className={cn(
              "absolute right-2 top-1/2 z-20 -translate-y-1/2 inline-flex size-9 items-center justify-center rounded-full border border-border/60 bg-background/85 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              controlsClassName
            )}
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>

          <div
            className={cn(
              "mt-2 flex justify-center gap-1.5",
              indicatorClassName
            )}
          >
            {pages.map((ad, i) => (
              <button
                key={ad.id}
                type="button"
                onClick={() => handleManual(i)}
                aria-label={`Afficher la publicité ${i + 1} sur ${pageCount}`}
                aria-current={i === safeIndex ? "true" : undefined}
                className={cn(
                  "h-1.5 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  i === safeIndex
                    ? "w-5 bg-primary"
                    : "w-1.5 bg-muted-foreground/40 hover:bg-muted-foreground/70"
                )}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
