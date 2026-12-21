/**
 * Moteur de diffusion publicitaire centralisé.
 *
 * Source de vérité unique pour l'éligibilité d'une campagne à un emplacement.
 * Utilisé par :
 * - le cache serveur (lib/publicite.ts) et la route publique /api/publicite/slot
 * - /api/ads/event (validation des impressions/clics)
 * - les statistiques et le cron de planification
 *
 * Règles :
 * - campagne publiée (statut "active" ou "scheduled") et non suspendue ;
 * - date de début absente ou <= maintenant ;
 * - date de fin absente ou > maintenant ;
 * - média disponible (champ image non vide) ;
 * - slot ciblé dans slotIds ;
 * - tri : priorité décroissante, ordre d'affichage décroissant, création récente.
 */

import { db } from "@/db"
import { adCampaign } from "@/db/schema"
import { and, desc, eq, gt, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm"
import { errorMessage } from "@/lib/errors"
import { withTransientRetry } from "@/lib/transient-retry"
import {
  AD_SLOT_IDS,
  isPublishedStatus,
  isValidSlotId,
  sanitizeCampaignUrl,
  type AdMediaType,
  type GpSlotId,
} from "@/lib/publicite-config"

export const PUBLIC_SLOT_IDS = AD_SLOT_IDS
export type PublicSlotId = GpSlotId

export { isValidSlotId }

/** Données d'une campagne éligible à la diffusion (sérialisable client). */
export type AdSlotCampaign = {
  id: string
  image: string | null
  mediaType: AdMediaType
  linkUrl: string | null
  slotIds: string[]
  startAt: Date | string | null
  endAt: Date | string | null
  status: string
  priority: number
  displayOrder: number
  createdAt: Date | string
}

/** Ancien nom conservé pour compatibilité. */
export type EligibleCampaign = AdSlotCampaign

/** Sélection commune des champs d'une campagne. */
export const adCampaignPublicSelect = {
  id: adCampaign.id,
  image: adCampaign.image,
  mediaType: adCampaign.mediaType,
  linkUrl: adCampaign.linkUrl,
  slotIds: adCampaign.slotIds,
  startAt: adCampaign.startAt,
  endAt: adCampaign.endAt,
  status: adCampaign.status,
  priority: adCampaign.priority,
  displayOrder: adCampaign.displayOrder,
  createdAt: adCampaign.createdAt,
}

function toDateMs(value: Date | string | null | undefined): number | null {
  if (value == null) return null
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime()
  return Number.isFinite(ms) ? ms : null
}

/**
 * Vérification pure et synchrone d'éligibilité (testable sans base).
 */
export function isCampaignDeliverable(
  campaign: {
    status: string
    image: string | null
    slotIds?: string[] | null
    startAt?: Date | string | null
    endAt?: Date | string | null
  },
  now: Date = new Date(),
  slotId?: string
): boolean {
  if (!isPublishedStatus(campaign.status)) return false
  if (!campaign.image || campaign.image.trim() === "") return false

  const nowMs = now.getTime()
  const startMs = toDateMs(campaign.startAt)
  const endMs = toDateMs(campaign.endAt)
  if (startMs !== null && startMs > nowMs) return false
  if (endMs !== null && endMs <= nowMs) return false

  if (slotId) {
    const slots = Array.isArray(campaign.slotIds) ? campaign.slotIds : []
    if (!slots.includes(slotId)) return false
  }
  return true
}

/** Nettoie l'URL de destination avant exposition côté public. */
function sanitizeDeliveryRow(row: AdSlotCampaign): AdSlotCampaign {
  return { ...row, linkUrl: sanitizeCampaignUrl(row.linkUrl) }
}

/** Filtre SQL : statut publié, dates courantes, média présent. */
function deliverableWhere(now: Date) {
  return and(
    or(eq(adCampaign.status, "active"), eq(adCampaign.status, "scheduled")),
    or(isNull(adCampaign.startAt), lte(adCampaign.startAt, now)),
    or(isNull(adCampaign.endAt), gt(adCampaign.endAt, now)),
    isNotNull(adCampaign.image),
    ne(adCampaign.image, "")
  )
}

function orderCampaigns() {
  return [
    desc(adCampaign.priority),
    desc(adCampaign.displayOrder),
    desc(adCampaign.createdAt),
  ]
}

/**
 * Récupère les campagnes éligibles pour UN emplacement.
 */
export async function getEligibleCampaignsForSlot(
  slotId: string
): Promise<AdSlotCampaign[]> {
  if (!isValidSlotId(slotId)) return []
  const now = new Date()

  try {
    const rows: AdSlotCampaign[] = await withTransientRetry(async () => {
      const campaigns = await db
        .select(adCampaignPublicSelect)
        .from(adCampaign)
        .where(
          and(
            sql`${adCampaign.slotIds} && ARRAY[${slotId}]::text[]`,
            deliverableWhere(now)
          )
        )
        .orderBy(...orderCampaigns())

      return (campaigns as AdSlotCampaign[])
        .filter((campaign) => {
          const slots = Array.isArray(campaign.slotIds) ? campaign.slotIds : []
          return slots.includes(slotId) && isCampaignDeliverable(campaign, now, slotId)
        })
        .map(sanitizeDeliveryRow)
    })

    return rows
  } catch (error) {
    console.error(
      `[ad-delivery] getEligibleCampaignsForSlot(${slotId}) error:`,
      errorMessage(error)
    )
    return []
  }
}

/**
 * Récupère les campagnes éligibles pour plusieurs emplacements en une seule
 * requête. Une campagne multi-slots apparaît dans chaque emplacement ciblé.
 */
export async function getEligibleCampaignsForSlots(
  slotIds: readonly string[]
): Promise<Record<string, AdSlotCampaign[]>> {
  const validSlots = slotIds.filter(isValidSlotId)
  const result: Record<string, AdSlotCampaign[]> = {}
  for (const slotId of validSlots) result[slotId] = []

  if (validSlots.length === 0) return result

  const now = new Date()
  try {
    const campaigns: AdSlotCampaign[] = await withTransientRetry(async () => {
      const rows = await db
        .select(adCampaignPublicSelect)
        .from(adCampaign)
        .where(
          and(
            or(
              ...validSlots.map(
                (slotId) =>
                  sql`${adCampaign.slotIds} && ARRAY[${slotId}]::text[]`
              )
            ),
            deliverableWhere(now)
          )
        )
        .orderBy(...orderCampaigns())

      return (rows as AdSlotCampaign[])
        .filter((campaign) => isCampaignDeliverable(campaign, now))
        .map(sanitizeDeliveryRow)
    })

    for (const campaign of campaigns) {
      const slots = Array.isArray(campaign.slotIds) ? campaign.slotIds : []
      for (const slotId of validSlots) {
        if (slots.includes(slotId)) {
          result[slotId].push(campaign)
        }
      }
    }
    return result
  } catch (error) {
    console.error(
      "[ad-delivery] getEligibleCampaignsForSlots error:",
      errorMessage(error)
    )
    return result
  }
}

/**
 * Vérifie qu'une campagne est éligible sur un slot à l'instant présent.
 * Utilisée par l'API d'événements pour valider une impression/un clic.
 */
export async function isCampaignEligibleForSlot(
  campaignId: string,
  slotId: string
): Promise<boolean> {
  if (!isValidSlotId(slotId)) return false
  const now = new Date()

  try {
    const [campaign] = await db
      .select({
        status: adCampaign.status,
        image: adCampaign.image,
        slotIds: adCampaign.slotIds,
        startAt: adCampaign.startAt,
        endAt: adCampaign.endAt,
      })
      .from(adCampaign)
      .where(
        and(eq(adCampaign.id, campaignId), deliverableWhere(now))
      )
      .limit(1)

    if (!campaign) return false
    return isCampaignDeliverable(campaign, now, slotId)
  } catch (error) {
    console.error(
      `[ad-delivery] isCampaignEligibleForSlot(${campaignId}, ${slotId}) error:`,
      errorMessage(error)
    )
    return false
  }
}
