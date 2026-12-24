"use client";

import { useEffect, useRef } from "react";
import {
  IMPRESSION_MIN_VISIBLE_MS,
  IMPRESSION_VISIBLE_RATIO,
  sendImpressionEvent,
} from "@/lib/ads-client";

/**
 * Hook de suivi d'impression publicitaire.
 *
 * - Déclenche sendImpressionEvent(adId, slotId) quand l'élément est visible
 *   (ratio >= IMPRESSION_VISIBLE_RATIO pendant IMPRESSION_MIN_VISIBLE_MS).
 * - Dédupliqué par montage (ref) et par jour/campagne côté client
 *   (localStorage) ainsi que côté serveur (eventKey unique).
 * - N'envoie rien sans consentement (vérifié dans ads-client).
 * - Ne s'exécute pas à chaque rendu React.
 */
export function useImpressionTracker(
  adId: string,
  slotId?: string,
  enabled = true
) {
  const ref = useRef<HTMLDivElement>(null);
  const counted = useRef(false);

  useEffect(() => {
    if (!enabled || counted.current) return;
    if (typeof IntersectionObserver === "undefined") return;

    const el = ref.current;
    if (!el) return;

    let timer: ReturnType<typeof setTimeout> | null = null;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.isIntersecting &&
            entry.intersectionRatio >= IMPRESSION_VISIBLE_RATIO
          ) {
            if (!timer && !counted.current) {
              timer = setTimeout(() => {
                timer = null;
                if (counted.current) return;
                counted.current = true;
                sendImpressionEvent(adId, slotId);
                observer.disconnect();
              }, IMPRESSION_MIN_VISIBLE_MS);
            }
          } else if (timer) {
            clearTimeout(timer);
            timer = null;
          }
        }
      },
      { threshold: [0, IMPRESSION_VISIBLE_RATIO, 1] }
    );

    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [adId, slotId, enabled]);

  return ref;
}
