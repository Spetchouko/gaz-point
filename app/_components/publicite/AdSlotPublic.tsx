import {
  PubliciteBanner,
} from "./PubliciteBanner";
import {
  PubliciteCard,
} from "./PubliciteCard";
import {
  PubliciteGrid,
} from "./PubliciteGrid";
import {
  PubliciteCarousel,
} from "./PubliciteCarousel";
import { getCachedAdCampaignsForSlot, getSlotInfo } from "@/lib/publicite";
import type { AdSlotBannerData } from "@/lib/publicite";
import type { AdFormat } from "@/lib/publicite-config";

export type { AdFormat };

export interface AdSlotPublicProps {
  /** Identifiant de l'emplacement publicitaire (ex: GP-PUBLIC-01) */
  slotId: string;
  /** Format de présentation (par défaut celui du registre central) */
  format?: AdFormat;
  /** Publicités déjà récupérées par la page (évite les requêtes redondantes) */
  ads?: AdSlotBannerData[];
  /** Classe CSS additionnelle */
  className?: string;
  /** Visuel prioritaire (au-dessus de la ligne de flottaison) */
  priority?: boolean;
}

/**
 * AdSlotPublic — Composant serveur d'emplacement publicitaire.
 *
 * - Les campagnes sont fournies par la page (une seule requête serveur cachée
 *   pour tous les emplacements) ou récupérées via le cache serveur.
 * - Retourne `null` si aucune campagne éligible : aucun cadre, aucune hauteur
 *   réservée, aucun élément HTML quand l'emplacement est vide.
 */
export async function AdSlotPublic({
  slotId,
  format,
  ads: adsProp,
  className,
  priority = false,
}: AdSlotPublicProps) {
  const info = getSlotInfo(slotId);
  const resolvedFormat = format ?? info.format;

  const ads =
    adsProp !== undefined
      ? adsProp
      : await getCachedAdCampaignsForSlot(slotId);

  // Règle absolue : emplacement vide = rien affiché
  if (!ads || ads.length === 0) {
    return null;
  }

  switch (resolvedFormat) {
    case "banner":
      return (
        <PubliciteBanner
          slotId={slotId}
          slotLabel={info.label}
          ads={ads}
          className={className}
          priority={priority}
        />
      );
    case "card":
      return (
        <PubliciteCard
          slotId={slotId}
          slotLabel={info.label}
          ads={ads}
          className={className}
          priority={priority}
        />
      );
    case "grid":
      return (
        <PubliciteGrid
          slotId={slotId}
          slotLabel={info.label}
          ads={ads}
          className={className}
          priority={priority}
        />
      );
    case "carousel":
      return (
        <PubliciteCarousel
          slotId={slotId}
          slotLabel={info.label}
          ads={ads}
          className={className}
          priority={priority}
        />
      );
  }
}
