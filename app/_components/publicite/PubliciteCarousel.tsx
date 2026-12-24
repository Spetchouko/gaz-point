"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AdSlotBannerData } from "@/lib/publicite";
import { AdCreative } from "./AdCreative";

export interface PubliciteCarouselProps {
  slotId: string;
  slotLabel: string;
  ads: AdSlotBannerData[];
  className?: string;
  priority?: boolean;
}

const ROTATE_MS = 6000;

/**
 * Format D — Carrousel horizontal léger (scroll-snap natif).
 *
 * - Plusieurs campagnes : défilement tactile fluide, flèches accessibles,
 *   indicateurs synchronisés avec la position réelle.
 * - Rotation automatique douce toutes les 6 s, mise en pause au survol, au
 *   focus, au toucher/pointeur et lorsque l'onglet est masqué.
 * - `prefers-reduced-motion` : rotation automatique désactivée, navigation
 *   manuelle conservée.
 * - Une seule campagne : carte statique sans contrôles.
 * - Aucune publicité : rendu nul.
 */
export function PubliciteCarousel({
  slotId,
  slotLabel,
  ads,
  className,
  priority = false,
}: PubliciteCarouselProps) {
  const eligible = ads.filter((ad) => Boolean(ad && ad.image));
  if (eligible.length === 0) return null;

  if (eligible.length === 1) {
    return (
      <div
        aria-label={`Publicité : ${slotLabel}`}
        role="region"
        aria-roledescription="publicité"
        className={cn("w-full", className)}
      >
        <article className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
          <div className="relative aspect-[4/3] w-full">
            <AdCreative
              ad={eligible[0]}
              slotId={slotId}
              priority={priority}
              mediaClassName="h-full w-full"
            />
          </div>
        </article>
      </div>
    );
  }

  return (
    <CarouselInner
      ads={eligible}
      slotId={slotId}
      slotLabel={slotLabel}
      className={className}
      priority={priority}
    />
  );
}

function CarouselInner({
  ads,
  slotId,
  slotLabel,
  className,
  priority,
}: {
  ads: AdSlotBannerData[];
  slotId: string;
  slotLabel: string;
  className?: string;
  priority?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [documentHidden, setDocumentHidden] = useState(false);
  const interactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Synchronise l'indicateur actif avec la position réelle du scroll.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const children = Array.from(track.children) as HTMLElement[];
      if (children.length === 0) return;
      const trackLeft = track.getBoundingClientRect().left;
      let closest = 0;
      let closestDist = Number.POSITIVE_INFINITY;
      children.forEach((child, i) => {
        const dist = Math.abs(child.getBoundingClientRect().left - trackLeft);
        if (dist < closestDist) {
          closestDist = dist;
          closest = i;
        }
      });
      setActiveIndex(closest);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  const goTo = useCallback(
    (index: number, behavior: ScrollBehavior = "smooth") => {
      const track = trackRef.current;
      if (!track) return;
      const count = ads.length;
      const target = ((index % count) + count) % count;
      const child = track.children[target] as HTMLElement | undefined;
      if (!child) return;
      const left =
        child.offsetLeft - track.offsetLeft - (track.clientWidth - child.clientWidth) / 2;
      track.scrollTo({ left: Math.max(0, left), behavior });
      setActiveIndex(target);
    },
    [ads.length]
  );

  const markInteraction = useCallback(() => {
    setPaused(true);
    if (interactionTimer.current) clearTimeout(interactionTimer.current);
    interactionTimer.current = setTimeout(() => setPaused(false), ROTATE_MS);
  }, []);

  const handleManual = useCallback(
    (next: number) => {
      markInteraction();
      goTo(next, reducedMotion ? "auto" : "smooth");
    },
    [goTo, markInteraction, reducedMotion]
  );

  const shouldRotate =
    ads.length > 1 && !paused && !reducedMotion && !documentHidden;

  useEffect(() => {
    if (!shouldRotate) return;
    const id = window.setInterval(() => {
      const track = trackRef.current;
      if (!track) return;
      // Calcule l'index suivant à partir de la position réelle.
      const children = Array.from(track.children) as HTMLElement[];
      const trackLeft = track.getBoundingClientRect().left;
      let current = activeIndex;
      let best = Number.POSITIVE_INFINITY;
      children.forEach((child, i) => {
        const dist = Math.abs(child.getBoundingClientRect().left - trackLeft);
        if (dist < best) {
          best = dist;
          current = i;
        }
      });
      const next = (current + 1) % ads.length;
      goTo(next);
    }, ROTATE_MS);
    return () => window.clearInterval(id);
  }, [shouldRotate, ads.length, activeIndex, goTo]);

  return (
    <div
      aria-label={`Carrousel publicitaire : ${slotLabel}`}
      role="region"
      aria-roledescription="carrousel publicitaire"
      className={cn("relative w-full", className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      onPointerDown={markInteraction}
      onTouchStart={markInteraction}
    >
      <div className="relative px-1 sm:px-10">
        <div
          ref={trackRef}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 motion-safe:scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden md:gap-4"
        >
          {ads.map((ad) => (
            <div
              key={ad.id}
              className="w-[86%] flex-shrink-0 snap-center sm:w-[62%] lg:w-[48%]"
            >
              <article className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
                <div className="relative aspect-[16/10] w-full">
                  <AdCreative
                    ad={ad}
                    slotId={slotId}
                    priority={priority}
                    mediaClassName="h-full w-full"
                  />
                </div>
              </article>
            </div>
          ))}
        </div>

        {/* Flèches : toujours disponibles pour la navigation manuelle */}
        <button
          type="button"
          onClick={() => handleManual(activeIndex - 1)}
          aria-label="Publicité précédente"
          className="absolute left-0 top-1/2 z-20 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border/60 bg-background/90 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:inline-flex"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => handleManual(activeIndex + 1)}
          aria-label="Publicité suivante"
          className="absolute right-0 top-1/2 z-20 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border/60 bg-background/90 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:inline-flex"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>

      {/* Indicateurs discrets, synchronisés avec la position réelle */}
      <div className="mt-2 flex justify-center gap-1.5">
        {ads.map((ad, i) => (
          <button
            key={ad.id}
            type="button"
            onClick={() => handleManual(i)}
            aria-label={`Afficher la publicité ${i + 1} sur ${ads.length}`}
            aria-current={i === activeIndex ? "true" : undefined}
            className={cn(
              "h-1.5 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              i === activeIndex
                ? "w-5 bg-primary"
                : "w-1.5 bg-muted-foreground/40 hover:bg-muted-foreground/70"
            )}
          />
        ))}
      </div>
    </div>
  );
}
