"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { getSlotInfo } from "@/lib/publicite-config";
import { PubliciteCard } from "./PubliciteCard";
import { PubliciteCarousel } from "./PubliciteCarousel";
import type { AdSlotBannerData } from "@/lib/publicite";

export interface DashboardAdSlotProps {
  /** Identifiant de l'emplacement : GP-CLIENT-01 ou GP-VENDOR-01 */
  slotId: "GP-CLIENT-01" | "GP-VENDOR-01";
  /** Classe CSS additionnelle */
  className?: string;
}

const CLIENT_CACHE_TTL_MS = 60_000

type CacheEntry = { ads: AdSlotBannerData[]; fetchedAt: number }

/**
 * Cache mémoire partagé entre tous les emplacements de dashboard : évite les
 * requêtes répétées à chaque montage/navigation tant que la donnée est fraîche.
 */
const dashboardAdsCache = new Map<string, CacheEntry>()
const dashboardAdsInFlight = new Map<string, Promise<AdSlotBannerData[]>>()

function fetchDashboardAds(slotId: string): Promise<AdSlotBannerData[]> {
  const cached = dashboardAdsCache.get(slotId)
  if (cached && Date.now() - cached.fetchedAt < CLIENT_CACHE_TTL_MS) {
    return Promise.resolve(cached.ads)
  }
  const inFlight = dashboardAdsInFlight.get(slotId)
  if (inFlight) return inFlight

  const request = fetch(
    `/api/publicite/slot?slot=${encodeURIComponent(slotId)}`,
    { headers: { Accept: "application/json" } }
  )
    .then(async (res) => {
      if (!res.ok) throw new Error("Impossible de charger les publicités")
      const data = await res.json()
      const ads: AdSlotBannerData[] = Array.isArray(data)
        ? data
        : data.publicites ?? []
      dashboardAdsCache.set(slotId, { ads, fetchedAt: Date.now() })
      return ads
    })
    .finally(() => {
      dashboardAdsInFlight.delete(slotId)
    })

  dashboardAdsInFlight.set(slotId, request)
  return request
}

/**
 * DashboardAdSlot — Emplacement publicitaire discret pour dashboard.
 *
 * - Chargement différé lorsque le conteneur approche du viewport (aucune
 *   requête inutile si l'emplacement n'est pas visible).
 * - Cache mémoire partagé 60 s + réponse HTTP cacheable : pas de polling ni de
 *   requête répétée à chaque rendu.
 * - Retourne `null` tant que rien n'est chargé/éligible ou en cas d'erreur :
 *   aucun cadre vide, aucune hauteur réservée.
 * - Une seule publicité : carte statique ; plusieurs : carrousel.
 */
export function DashboardAdSlot({
  slotId,
  className,
}: DashboardAdSlotProps) {
  const [ads, setAds] = useState<AdSlotBannerData[] | null>(() => {
    const cached = dashboardAdsCache.get(slotId)
    if (cached && Date.now() - cached.fetchedAt < CLIENT_CACHE_TTL_MS) {
      return cached.ads
    }
    return null
  });
  const wrapperRef = useRef<HTMLDivElement>(null);
  const requestedRef = useRef(false);

  useEffect(() => {
    if (requestedRef.current) return;
    const el = wrapperRef.current;
    if (!el) return;

    let cancelled = false;

    const load = () => {
      if (requestedRef.current) return;
      requestedRef.current = true;
      fetchDashboardAds(slotId)
        .then((result) => {
          if (!cancelled) setAds(result);
        })
        .catch(() => {
          if (!cancelled) setAds([]);
        });
    };

    if (typeof IntersectionObserver === "undefined") {
      load();
      return () => {
        cancelled = true;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [slotId]);

  const loaded = ads !== null;
  const eligible = ads?.filter((ad) => Boolean(ad && ad.image)) ?? [];

  // Emplacement vide : aucun HTML, aucune hauteur, aucune marge.
  if (loaded && eligible.length === 0) return null;

  const slotInfo = getSlotInfo(slotId);

  return (
    <div
      ref={wrapperRef}
      className={loaded ? cn(className) : "h-0 w-0 overflow-hidden"}
      aria-hidden={!loaded ? true : undefined}
    >
      {!loaded ? null : (
        <div
          aria-label={`Emplacement publicitaire : ${slotInfo.label}`}
          role="region"
          aria-roledescription="emplacement publicitaire"
        >
          {eligible.length === 1 ? (
            <PubliciteCard
              slotId={slotId}
              slotLabel={slotInfo.label}
              ads={eligible}
            />
          ) : (
            <PubliciteCarousel
              slotId={slotId}
              slotLabel={slotInfo.label}
              ads={eligible}
              className="mx-auto max-w-md"
            />
          )}
        </div>
      )}
    </div>
  );
}
