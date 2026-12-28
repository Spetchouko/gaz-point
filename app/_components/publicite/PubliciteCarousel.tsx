"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

const ROTATE_MS = 5000;

/**
 * Format unique — Slider publicitaire commun aux 6 emplacements GP-*.
 *
 * - Une seule bannière visible à la fois, occupant l'emplacement en entier.
 * - Défilement automatique de droite vers la gauche toutes les 5 secondes.
 * - Boucle continue : après la dernière bannière, reprise à la première.
 * - Transition fluide (glissement), sans saut ni clignotement.
 * - Une seule publicité : affichage statique, aucune animation inutile.
 * - `prefers-reduced-motion` : animation automatique désactivée.
 * - Aucune publicité : rendu nul (barre bleue incluse).
 * - Au-dessus de la bannière : barre bleue « Zone publicitaire »,
 *   même largeur que la zone publicitaire, centrée.
 * - Visuels en object-contain : aucun recadrage ni déformation du flyer.
 */
export function PubliciteCarousel({
  slotId,
  slotLabel,
  ads,
  className,
  priority = false,
}: PubliciteCarouselProps) {
  const eligible = ads.filter((ad) => Boolean(ad && ad.image));

  const [activeIndex, setActiveIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const advance = useCallback(() => {
    if (eligible.length === 0) return;
    setActiveIndex((prev) => (prev + 1) % eligible.length);
  }, [eligible.length]);

  const shouldAnimate = eligible.length > 1 && !reducedMotion;

  useEffect(() => {
    if (!shouldAnimate) return;

    const tick = () => {
      advance();
      timerRef.current = setTimeout(tick, ROTATE_MS);
    };

    timerRef.current = setTimeout(tick, ROTATE_MS);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [shouldAnimate, advance]);

  // Aucune publicité éligible : aucun rendu, aucune barre bleue.
  if (eligible.length === 0) return null;

  return (
    <PubliciteSlotWrapper slotLabel={slotLabel} className={cn("w-full", className)}>
      <div
        aria-label={`Zone publicitaire : ${slotLabel}`}
        role="region"
        aria-roledescription="emplacement publicitaire"
        className="relative w-full overflow-hidden"
      >
        <div
          className="flex transition-transform duration-500 ease-in-out"
          style={{
            transform: `translateX(-${activeIndex * 100}%)`,
          }}
        >
          {eligible.map((ad) => (
            <div key={ad.id} className="w-full shrink-0">
              <article className="w-full overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
                <div className="relative aspect-[8/3] w-full">
                  <AdCreative
                    ad={ad}
                    slotId={slotId}
                    priority={priority}
                    mediaClassName="h-full w-full object-contain"
                  />
                </div>
              </article>
            </div>
          ))}
        </div>
      </div>
    </PubliciteSlotWrapper>
  );
}

/**
 * Conteneur commun d'emplacement publicitaire.
 *
 * Affiche une barre bleue « Zone publicitaire » immédiatement au-dessus
 * de la bannière, de la même largeur et centrée avec elle.
 */
function PubliciteSlotWrapper({
  children,
  slotLabel,
  className,
}: {
  children: React.ReactNode;
  slotLabel: string;
  className?: string;
}) {
  return (
    <div
      aria-label={`Zone publicitaire : ${slotLabel}`}
      role="region"
      aria-roledescription="emplacement publicitaire"
      className={cn("w-full mx-auto max-w-[800px]", className)}
    >
      <div className="w-full bg-primary text-white text-center text-sm font-medium py-1.5 rounded-t-md">
        Zone publicitaire
      </div>
      {children}
    </div>
  );
}
