"use client";

import { cn } from "@/lib/utils";
import type { AdSlotBannerData } from "@/lib/publicite";
import { AdCreative } from "./AdCreative";
import { AdRotator } from "./AdRotator";

export interface PubliciteGridProps {
  slotId: string;
  slotLabel: string;
  ads: AdSlotBannerData[];
  className?: string;
  priority?: boolean;
}

const GRID_PAGE_SIZE = 3;

/**
 * Format C — Grille asymétrique responsive.
 *
 * - Une grande carte à gauche (sur desktop) et deux cartes empilées à droite.
 * - Sur mobile/tablette : empilement vertical ou 2 colonnes selon la largeur.
 * - Visuels en object-contain : aucune déformation ni recadrage.
 * - Plus de 3 campagnes : rotation par groupes de 3 avec navigation douce.
 */
export function PubliciteGrid({
  slotId,
  slotLabel,
  ads,
  className,
  priority = false,
}: PubliciteGridProps) {
  const eligible = ads.filter((ad) => Boolean(ad && ad.image));
  if (eligible.length === 0) return null;

  // Regroupe les publicités en pages de 3 pour la grille asymétrique.
  const groups: AdSlotBannerData[][] = [];
  for (let i = 0; i < eligible.length; i += GRID_PAGE_SIZE) {
    groups.push(eligible.slice(i, i + GRID_PAGE_SIZE));
  }

  return (
    <div
      aria-label={`Publicité : ${slotLabel}`}
      role="region"
      aria-roledescription="publicité"
      className={cn("w-full", className)}
    >
      <AdRotator
        ads={groups.map((group) => group[0])}
        renderPage={(_pageAds, index) => {
          const group = groups[index] ?? groups[0];
          return (
            <GridPage
              group={group}
              slotId={slotId}
              priority={priority}
              slotLabel={slotLabel}
            />
          );
        }}
        indicatorClassName="mt-3"
      />
    </div>
  );
}

function GridPage({
  group,
  slotId,
  priority,
  slotLabel,
}: {
  group: AdSlotBannerData[];
  slotId: string;
  priority?: boolean;
  slotLabel: string;
}) {
  const [main, side1, side2] = group;

  if (!main) return null;

  // Une seule publicité : carte unique centrée.
  if (!side1) {
    return (
      <article className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
        <div className="relative aspect-[4/3] w-full">
          <AdCreative
            ad={main}
            slotId={slotId}
            priority={priority}
            mediaClassName="h-full w-full"
          />
        </div>
      </article>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4">
      {/* Grande carte principale à gauche (2 rangées sur desktop) */}
      <article className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm sm:row-span-2">
        <div className="relative aspect-[4/3] w-full sm:h-full sm:aspect-auto sm:min-h-[260px]">
          <AdCreative
            ad={main}
            slotId={slotId}
            priority={priority}
            mediaClassName="h-full w-full"
          />
        </div>
      </article>

      <div className="flex flex-col gap-3 md:gap-4">
        <article className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
          <div className="relative aspect-[16/10] w-full">
            <AdCreative
              ad={side1}
              slotId={slotId}
              mediaClassName="h-full w-full"
            />
          </div>
        </article>
        {side2 ? (
          <article className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
            <div className="relative aspect-[16/10] w-full">
              <AdCreative
                ad={side2}
                slotId={slotId}
                mediaClassName="h-full w-full"
              />
            </div>
          </article>
        ) : null}
      </div>
      <span className="sr-only">{slotLabel}</span>
    </div>
  );
}
