"use client";

import { cn } from "@/lib/utils";
import type { AdSlotBannerData } from "@/lib/publicite";
import { AdCreative } from "./AdCreative";
import { AdRotator } from "./AdRotator";

export interface PubliciteCardProps {
  slotId: string;
  slotLabel: string;
  ads: AdSlotBannerData[];
  className?: string;
  /** true pour le premier visuel visible. */
  priority?: boolean;
}

/**
 * Format B — Carte promotionnelle autonome.
 *
 * - Visuel dominant affiché en entier (object-contain), sans recadrage.
 * - Coins arrondis, ombre légère, largeur maîtrisée sur desktop.
 * - Plusieurs campagnes actives : rotation douce avec indicateurs discrets
 *   et navigation manuelle ; une seule : rendu statique.
 */
export function PubliciteCard({
  slotId,
  slotLabel,
  ads,
  className,
  priority = false,
}: PubliciteCardProps) {
  const eligible = ads.filter((ad) => Boolean(ad && ad.image));
  if (eligible.length === 0) return null;

  return (
    <div
      aria-label={`Publicité : ${slotLabel}`}
      role="region"
      aria-roledescription="publicité"
      className={cn("w-full", className)}
    >
      <div className="mx-auto w-full max-w-md">
        <AdRotator
          ads={eligible}
          renderPage={(_pageAds, index) => {
            const ad = eligible[index] ?? eligible[0];
            return (
              <article className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
                <div className="relative w-full aspect-[4/3]">
                  <AdCreative
                    ad={ad}
                    slotId={slotId}
                    priority={priority}
                    mediaClassName="h-full w-full"
                  />
                </div>
              </article>
            );
          }}
          indicatorClassName="mt-2"
        />
      </div>
    </div>
  );
}
