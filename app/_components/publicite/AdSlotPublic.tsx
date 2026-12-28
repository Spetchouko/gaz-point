import { PubliciteCarousel } from "./PubliciteCarousel";
import { getCachedAdCampaignsForSlot, getSlotInfo } from "@/lib/publicite";
import type { AdSlotBannerData } from "@/lib/publicite";
import type { AdFormat } from "@/lib/publicite-config";

export type { AdFormat };

export interface AdSlotPublicProps {
  /** Identifiant de l'emplacement publicitaire (ex: GP-PUBLIC-01) */
  slotId: string;
  /** Format de présentation (toujours "carousel" pour les 6 emplacements) */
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
 * - Tous les 6 emplacements utilisent le carousel commun (format 800 × 300 px,
 *   ratio 8:3).
 */
export async function AdSlotPublic({
  slotId,
  ads: adsProp,
  className,
  priority = false,
}: AdSlotPublicProps) {
  const info = getSlotInfo(slotId);

  const ads =
    adsProp !== undefined
      ? adsProp
      : await getCachedAdCampaignsForSlot(slotId);

  // Règle absolue : emplacement vide = rien affiché
  if (!ads || ads.length === 0) {
    return null;
  }

  // Tous les emplacements utilisent le carousel commun.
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
