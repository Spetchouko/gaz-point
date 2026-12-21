"use client";

import { cn } from "@/lib/utils";
import type { AdSlotBannerData } from "@/lib/publicite";
import { AdCreative } from "./AdCreative";
import { AdRotator } from "./AdRotator";

export interface PubliciteBannerProps {
  slotId: string;
  slotLabel: string;
  ads: AdSlotBannerData[];
  className?: string;
  /** true si l'emplacement est visible dès le premier écran. */
  priority?: boolean;
}

/**
 * Format A — Bannière horizontale responsive (inspiration Yango).
 *
 * - Visuel affiché en entier (object-contain), aucune déformation ni
 *   recadrage du contenu important.
 * - Bandeau large sur mobile, ratio plus panoramique sur tablette/desktop.
 * - Plusieurs campagnes actives : rotation douce avec indicateurs discrets,
 *   navigation manuelle, pause à l'interaction, respect de reduced-motion.
 * - Une seule campagne : rendu statique sans contrôles.
 */
export function PubliciteBanner({
  slotId,
  slotLabel,
  ads,
  className,
  priority = false,
}: PubliciteBannerProps) {
  const eligible = ads.filter((ad) => Boolean(ad && ad.image));
  if (eligible.length === 0) return null;

  return (
    <div
      aria-label={`Publicité : ${slotLabel}`}
      role="region"
      aria-roledescription="publicité"
      className={cn("w-full", className)}
    >
      <AdRotator
        ads={eligible}
        renderPage={(_pageAds, index) => {
          const ad = eligible[index] ?? eligible[0];
          return (
            <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
              <div className="w-full aspect-[16/7] sm:aspect-[16/5] md:aspect-[16/4]">
                <AdCreative
                  ad={ad}
                  slotId={slotId}
                  priority={priority}
                  mediaClassName="h-full w-full"
                />
              </div>
            </div>
          );
        }}
        indicatorClassName="mt-2"
      />
    </div>
  );
}
