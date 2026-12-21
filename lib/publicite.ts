import { unstable_cache } from "next/cache"
import {
  AD_SLOT_IDS,
  getSlotInfo as getConfigSlotInfo,
  type GpSlotId,
} from "@/lib/publicite-config"
import {
  getEligibleCampaignsForSlot,
  getEligibleCampaignsForSlots,
  type AdSlotCampaign,
} from "@/lib/ad-delivery"

/** Tag de cache partagé pour toutes les publicités. */
export const PUBLICITE_CACHE_TAG = "publicite:slots"

/** TTL du cache en secondes (60 s par défaut, surchargeable par env). */
export const PUBLICITE_CACHE_TTL = Number(
  process.env.PUBLICITE_CACHE_TTL ?? 60
)

export type AdSlotBannerData = AdSlotCampaign
export type PubliciteBannerData = AdSlotCampaign

export type FourSlotsCampaigns = Record<GpSlotId, AdSlotCampaign[]>

function emptyFourSlots(): FourSlotsCampaigns {
  const result = {} as FourSlotsCampaigns
  for (const slotId of AD_SLOT_IDS) result[slotId] = []
  return result
}

/** Récupération directe (sans cache Next) des 6 emplacements. */
export async function fetchAdCampaignsForFourSlots(): Promise<FourSlotsCampaigns> {
  const map = await getEligibleCampaignsForSlots(AD_SLOT_IDS)
  const result = emptyFourSlots()
  for (const slotId of AD_SLOT_IDS) {
    result[slotId] = map[slotId] ?? []
  }
  return result
}

/** Cache Next module-level (pas de nouvelle instance à chaque appel). */
const cachedSlotCampaigns = unstable_cache(
  async (slot: string): Promise<AdSlotCampaign[]> =>
    getEligibleCampaignsForSlot(slot),
  ["publicite-slot-v2"],
  {
    revalidate: PUBLICITE_CACHE_TTL,
    tags: [PUBLICITE_CACHE_TAG],
  }
)

const cachedFourSlotsCampaigns = unstable_cache(
  async (): Promise<FourSlotsCampaigns> => fetchAdCampaignsForFourSlots(),
  ["publicite-four-slots-v2"],
  {
    revalidate: PUBLICITE_CACHE_TTL,
    tags: [PUBLICITE_CACHE_TAG],
  }
)

function isNextCacheUnavailable(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes("incrementalCache") ||
      error.message.includes("static generation store"))
  )
}

/** Campagnes éligibles pour un slot, mises en cache avec tag d'invalidation. */
export async function getCachedAdCampaignsForSlot(
  slot: string
): Promise<AdSlotCampaign[]> {
  try {
    return await cachedSlotCampaigns(slot)
  } catch (error) {
    if (!isNextCacheUnavailable(error)) {
      console.warn(
        "[publicite] cache indisponible pour le slot",
        slot,
        ":",
        error instanceof Error ? error.message : error
      )
    }
    return getEligibleCampaignsForSlot(slot)
  }
}

/** Campagnes éligibles pour les 6 slots, une seule requête DB cachée. */
export async function getCachedAdCampaignsForFourSlots(): Promise<FourSlotsCampaigns> {
  try {
    return await cachedFourSlotsCampaigns()
  } catch (error) {
    if (!isNextCacheUnavailable(error)) {
      console.warn(
        "[publicite] cache indisponible pour les slots :",
        error instanceof Error ? error.message : error
      )
    }
    return fetchAdCampaignsForFourSlots()
  }
}

/** Invalide toutes les entrées de cache publicitaire (appelé par les mutations). */
export async function invalidatePubliciteCache(): Promise<void> {
  try {
    const { revalidateTag } = await import("next/cache")
    revalidateTag(PUBLICITE_CACHE_TAG, "max")
  } catch (error) {
    console.warn(
      "[publicite] impossible d'invalider le cache :",
      error instanceof Error ? error.message : error
    )
  }
}

/** Compatibilité ancienne API : liste directe pour un slot. */
export async function getPublicitesForSlot(
  slot: string
): Promise<AdSlotCampaign[]> {
  return getEligibleCampaignsForSlot(slot)
}

/** Alias de compatibilité. */
export const getCachedPublicitesForSlot = getCachedAdCampaignsForSlot
export const getCachedPublicitesForBothSlots = getCachedAdCampaignsForFourSlots
export const fetchPublicitesForBothSlots = fetchAdCampaignsForFourSlots

/** Informations d'affichage d'un slot (registre central). */
export function getSlotInfo(slotId: string) {
  return getConfigSlotInfo(slotId)
}
