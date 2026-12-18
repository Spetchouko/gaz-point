import { unstable_cache } from "next/cache"
import { db } from "@/db"
import { publicite } from "@/db/schema"
import { eq, and, lte, or, gt, isNull, asc, desc, inArray } from "drizzle-orm"
import { errorMessage } from "@/lib/errors"
import { PUBLICITE_SLOTS, PubliciteSlot } from "@/lib/publicite-config"
import { withTransientRetry } from "@/lib/transient-retry"

/**
 * Tag de cache partagé pour toutes les publicités.
 * Utilisé par `unstable_cache` et invalidé via `revalidateTag`.
 */
export const PUBLICITE_CACHE_TAG = "publicite:slots"

/**
 * TTL du cache en secondes (1 min par défaut, configurable via variable d'env).
 * Une valeur courte garantit qu'une publicité expirée n'est plus affichée
 * plus de 60 secondes après sa date de fin, sans intervention manuelle.
 * Next.js `unstable_cache` utilise `revalidate` pour le TTL.
 */
export const PUBLICITE_CACHE_TTL = Number(process.env.PUBLICITE_CACHE_TTL ?? 60)

/**
 * Données minimales envoyées au client (pas de données admin sensibles).
 * Champs utilisés par PubliciteCarousel / PubliciteBannerCard.
 */
export type PubliciteBannerData = {
  id: string
  title: string
  description: string | null
  image: string | null
  price: number | null
  priceLabel: string | null
  location: string | null
  phone: string | null
  linkUrl: string | null
  slot: string
  startAt: Date | string | null
  endAt: Date | string | null
  status: string
  duration: number | null
  priority: number
  displayOrder: number
  mode: "composed" | "full_banner"
  // Champs pour mode "composed" - Anciens (compatibilité)
  textAlign: "left" | "center" | "right" | null
  textColor: string | null
  backgroundOverlay: string | null
  imageFit: "cover" | "contain" | null
  titlePosition: string | null
  descriptionPosition: string | null
  // Nouveaux champs pour mode "composed" - Positionnement avancé
  titleHAlign?: "left" | "center" | "right" | null
  titleVAlign?: "top" | "middle" | "bottom" | null
  titleFontSize?: number | null
  titleColor?: string | null
  titleVisible?: boolean | null
  descHAlign?: "left" | "center" | "right" | null
  descVAlign?: "top" | "middle" | "bottom" | null
  descFontSize?: number | null
  descColor?: string | null
  descVisible?: boolean | null
  // Bouton CTA
  ctaText?: string | null
  ctaHAlign?: "left" | "center" | "right" | null
  ctaVAlign?: "top" | "middle" | "bottom" | null
  ctaBgColor?: string | null
  ctaTextColor?: string | null
  ctaVisible?: boolean | null
}

/**
 * Condition WHERE commune pour les publicités éligibles (actives, dans la période).
 */
function eligiblePublicitesWhere(now: Date) {
  return and(
    or(
      eq(publicite.status, "active"),
      and(eq(publicite.status, "scheduled"), lte(publicite.startAt, now))
    ),
    or(isNull(publicite.endAt), gt(publicite.endAt, now)),
    or(isNull(publicite.startAt), lte(publicite.startAt, now))
  )
}

/**
 * Sélection commune des champs PubliciteBannerData.
 */
const publiciteSelect = {
  id: publicite.id,
  title: publicite.title,
  description: publicite.description,
  // image retirée : servir via route dédiée GET /api/publicite/[id]/image
  // pour éviter de transmettre 5,5 Mo base64 à chaque page view / revalidation cache.
  price: publicite.price,
  priceLabel: publicite.priceLabel,
  location: publicite.location,
  phone: publicite.phone,
  linkUrl: publicite.linkUrl,
  slot: publicite.slot,
  status: publicite.status,
  startAt: publicite.startAt,
  endAt: publicite.endAt,
  duration: publicite.duration,
  priority: publicite.priority,
  displayOrder: publicite.displayOrder,
  mode: publicite.mode,
  // Anciens champs (compatibilité)
  textAlign: publicite.textAlign,
  textColor: publicite.textColor,
  backgroundOverlay: publicite.backgroundOverlay,
  imageFit: publicite.imageFit,
  titlePosition: publicite.titlePosition,
  descriptionPosition: publicite.descriptionPosition,
  // Nouveaux champs
  titleHAlign: publicite.titleHAlign,
  titleVAlign: publicite.titleVAlign,
  titleFontSize: publicite.titleFontSize,
  titleColor: publicite.titleColor,
  titleVisible: publicite.titleVisible,
  descHAlign: publicite.descHAlign,
  descVAlign: publicite.descVAlign,
  descFontSize: publicite.descFontSize,
  descColor: publicite.descColor,
  descVisible: publicite.descVisible,
  ctaText: publicite.ctaText,
  ctaHAlign: publicite.ctaHAlign,
  ctaVAlign: publicite.ctaVAlign,
  ctaBgColor: publicite.ctaBgColor,
  ctaTextColor: publicite.ctaTextColor,
  ctaVisible: publicite.ctaVisible,
  createdAt: publicite.createdAt,
} as const

/**
 * Récupère les publicités éligibles pour UN slot (version non-cachée, interne).
 * Tri : displayOrder ASC, priority DESC, createdAt DESC.
 */
async function fetchPublicitesForSlot(slot: string): Promise<PubliciteBannerData[]> {
  const now = new Date()
  try {
    const rows = await withTransientRetry(async () => {
      return await db
        .select(publiciteSelect)
        .from(publicite)
        .where(
          and(
            eq(publicite.slot, slot),
            eligiblePublicitesWhere(now)
          )
        )
        .orderBy(asc(publicite.displayOrder), desc(publicite.priority), desc(publicite.createdAt))
    })

    if (!rows || !Array.isArray(rows)) {
      console.warn("[publicite] Query returned null/undefined, returning empty array")
      return []
    }

    return rows as unknown as PubliciteBannerData[]
  } catch (error) {
    console.warn(
      `[publicite] fetchPublicitesForSlot(${slot}) impossible : ${errorMessage(error)}`
    )
    return []
  }
}

/**
 * Version cachée (unstable_cache) pour un slot unique.
 * TTL = PUBLICITE_CACHE_TTL (défaut 300s), tag = PUBLICITE_CACHE_TAG.
 * En développement, si le cache n'est pas disponible, on utilise la version non cachée.
 */
async function getCachedPublicitesForSlotImpl(slot: string) {
  try {
    const cached = unstable_cache(
      fetchPublicitesForSlot,
      ["publicite-slot", slot],
      {
        revalidate: PUBLICITE_CACHE_TTL,
        tags: [PUBLICITE_CACHE_TAG],
      }
    )
    return await cached(slot)
  } catch (error) {
    if (!(error instanceof Error && error.message.includes("incrementalCache"))) {
      console.warn(
        "[publicite] Échec du cache pour slot",
        slot,
        ":",
        error instanceof Error ? error.message : error
      )
    }
    return fetchPublicitesForSlot(slot)
  }
}

export const getCachedPublicitesForSlot = getCachedPublicitesForSlotImpl

/**
 * Récupère les publicités des QUATRE slots en une seule requête groupée (non cachée).
 * Utilisée par la page d'accueil pour un seul fetch.
 */
export async function fetchPublicitesForFourSlots(): Promise<{
  home_hero: PubliciteBannerData[]
  home_search: PubliciteBannerData[]
  PUBLIC_ABOVE_BENEFITS: PubliciteBannerData[]
  PUBLIC_ABOVE_SUBSCRIPTION_PLANS: PubliciteBannerData[]
}> {
  const now = new Date()
  const slotValues = PUBLICITE_SLOTS.map((s) => s.value)
  try {
    const rows = await withTransientRetry(async () => {
      return await db
        .select(publiciteSelect)
        .from(publicite)
        .where(
          and(
            inArray(publicite.slot, slotValues),
            eligiblePublicitesWhere(now)
          )
        )
        .orderBy(asc(publicite.displayOrder), desc(publicite.priority), desc(publicite.createdAt))
    })

    if (!rows || !Array.isArray(rows)) {
      console.warn("[publicite] Query returned null/undefined, returning empty arrays")
      return { home_hero: [], home_search: [], PUBLIC_ABOVE_BENEFITS: [], PUBLIC_ABOVE_SUBSCRIPTION_PLANS: [] }
    }

    const result: {
      home_hero: PubliciteBannerData[]
      home_search: PubliciteBannerData[]
      PUBLIC_ABOVE_BENEFITS: PubliciteBannerData[]
      PUBLIC_ABOVE_SUBSCRIPTION_PLANS: PubliciteBannerData[]
    } = {
      home_hero: [],
      home_search: [],
      PUBLIC_ABOVE_BENEFITS: [],
      PUBLIC_ABOVE_SUBSCRIPTION_PLANS: [],
    }
    for (const row of rows) {
      if (row.slot in result) {
        ; (result as Record<string, PubliciteBannerData[]>)[row.slot].push(row as unknown as PubliciteBannerData)
      }
    }
    return result
  } catch (error) {
    console.warn(
      `[publicite] fetchPublicitesForFourSlots impossible : ${errorMessage(error)}`
    )
    return { home_hero: [], home_search: [], PUBLIC_ABOVE_BENEFITS: [], PUBLIC_ABOVE_SUBSCRIPTION_PLANS: [] }
  }
}

/**
 * @deprecated Utiliser `fetchPublicitesForFourSlots`.
 * Conservé pour compatibilité avec les appelsants existants.
 */
export async function fetchPublicitesForBothSlots(): Promise<{
  home_hero: PubliciteBannerData[]
  home_search: PubliciteBannerData[]
}> {
  const all = await fetchPublicitesForFourSlots()
  return { home_hero: all.home_hero, home_search: all.home_search }
}

/**
 * Version cachée de la requête groupée des quatre slots.
 * Utilisée par la page d'accueil pour un seul fetch.
 */
async function getCachedPublicitesForFourSlotsImpl() {
  try {
    const cached = unstable_cache(
      fetchPublicitesForFourSlots,
      ["publicite-four-slots"],
      {
        revalidate: PUBLICITE_CACHE_TTL,
        tags: [PUBLICITE_CACHE_TAG],
      }
    )
    return await cached()
  } catch (error) {
    if (!(error instanceof Error && error.message.includes("incrementalCache"))) {
      console.warn(
        "[publicite] Échec du cache, utilisation de la requête directe :",
        error instanceof Error ? error.message : error
      )
    }
    return fetchPublicitesForFourSlots()
  }
}

export const getCachedPublicitesForFourSlots = getCachedPublicitesForFourSlotsImpl

/**
 * @deprecated Utiliser `getCachedPublicitesForFourSlots` côté serveur.
 * Conservé pour compatibilité temporaire.
 */
export async function getCachedPublicitesForBothSlots(): Promise<{
  home_hero: PubliciteBannerData[]
  home_search: PubliciteBannerData[]
}> {
  const all = await getCachedPublicitesForFourSlots()
  return { home_hero: all.home_hero, home_search: all.home_search }
}

/**
 * Invalide le cache publicités (appelé après CREATE/UPDATE/DELETE/cron).
 * Doit être appelé dans un contexte Server Action ou Route Handler.
 */
export async function invalidatePubliciteCache(): Promise<void> {
  const { revalidateTag } = await import("next/cache")
  revalidateTag(PUBLICITE_CACHE_TAG, "max")
}

/**
 * Fonction de compatibilité : ancien `getPublicitesForSlot` (non cachée).
 * @deprecated Utiliser `getCachedPublicitesForSlot` côté serveur.
 */
export async function getPublicitesForSlot(slot: string): Promise<PubliciteBannerData[]> {
  return fetchPublicitesForSlot(slot)
}