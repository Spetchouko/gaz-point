"use client";

import { useCallback } from "react";
import { cn } from "@/lib/utils";
import { sendClickEvent } from "@/lib/ads-client";
import { sanitizeCampaignUrl } from "@/lib/publicite-config";
import type { AdSlotCampaign } from "@/lib/ad-delivery";
import { AdVisual } from "./AdVisual";
import { useImpressionTracker } from "./useImpressionTracker";

export interface AdCreativeProps {
  ad: AdSlotCampaign;
  slotId: string;
  className?: string;
  /** Classe du conteneur visuel (ratio / hauteur). */
  mediaClassName?: string;
  /** true lorsque le visuel est au-dessus de la ligne de flottaison. */
  priority?: boolean;
  /** Active les contrôles natifs pour les vidéos (rare). */
  videoControls?: boolean;
}

/**
 * Visuel publicitaire cliquable et suivi.
 *
 * - L'impression est comptée une seule fois par publicité/jour lorsque le
 *   visuel est réellement visible (IntersectionObserver, 50 % pendant 1 s).
 * - Le clic est envoyé uniquement lorsque l'URL de destination est sûre
 *   (http/https public), avec ouverture externe sécurisée.
 * - Aucun texte de campagne n'est requis : le visuel porte le message.
 * - `object-contain` : aucune déformation ni recadrage du visuel.
 */
export function AdCreative({
  ad,
  slotId,
  className,
  mediaClassName,
  priority = false,
  videoControls = false,
}: AdCreativeProps) {
  const impressionRef = useImpressionTracker(ad.id, slotId);
  const href = sanitizeCampaignUrl(ad.linkUrl);

  const handleClick = useCallback(() => {
    sendClickEvent(ad.id, slotId);
  }, [ad.id, slotId]);

  if (!ad.image) return null;

  return (
    <div
      ref={impressionRef}
      className={cn(
        "relative h-full w-full overflow-hidden bg-muted/40",
        className
      )}
    >
      <div className={cn("h-full w-full", mediaClassName)}>
        <AdVisual
          src={ad.image}
          mediaType={ad.mediaType === "video" ? "video" : "image"}
          alt="Visuel publicitaire"
          priority={priority}
          clickable={Boolean(href)}
          controls={videoControls}
        />
      </div>

      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleClick}
          className="absolute inset-0 z-10 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          aria-label={`Ouvrir la publicité${ad.id ? ` ${ad.id}` : ""}`}
        >
          <span className="sr-only">Ouvrir la publicité</span>
        </a>
      ) : null}
    </div>
  );
}
