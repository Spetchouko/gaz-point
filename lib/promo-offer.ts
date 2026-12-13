import { db } from "@/db"
import { vendorPromoOffer, vendorPromoAccess, vendorSubscription, user } from "@/db/schema"
import { eq, and, desc, count } from "drizzle-orm"
import { createNotification, buildNotificationLink } from "@/lib/notifications"
import { withTransientRetry } from "@/lib/transient-retry"

/**
 * Domaine « offre promotionnelle globale » GazPoints.
 *
 * Une offre globale, quand elle est active et que sa période est courante,
 * attribue automatiquement un accès promotionnel à chaque nouveau vendeur
 * (et, à la demande de l'admin, à des vendeurs existants), sans paiement.
 *
 * Toutes les dates sont stockées en UTC (référence temps cohérente). L'affichage
 * côté dashboard s'adapte au fuseau horaire Cameroun (Africa/Douala).
 */

export type PromoOfferSource = "global" | "individual"

export interface PromoOffer {
  id: string
  title: string
  isActive: boolean
  startAt: Date
  endAt: Date
  durationDays: number
  createdBy: string
  createdAt: Date
  updatedAt: Date
}

/**
 * Récupère l'offre promotionnelle globale active à l'instant `now`, si elle
 * existe et que sa période est courante (startAt <= now <= endAt).
 *
 * Retourne null si aucune offre n'est active ou si la période n'est pas encore
 * débutée / déjà expirée. Jamais d'attribution prématurée.
 */
export async function getActivePromoOffer(now: Date = new Date()): Promise<PromoOffer | null> {
  try {
    const [offer] = await withTransientRetry(() =>
      db
        .select({
          id: vendorPromoOffer.id,
          title: vendorPromoOffer.title,
          isActive: vendorPromoOffer.isActive,
          startAt: vendorPromoOffer.startAt,
          endAt: vendorPromoOffer.endAt,
          durationDays: vendorPromoOffer.durationDays,
          createdBy: vendorPromoOffer.createdBy,
          createdAt: vendorPromoOffer.createdAt,
          updatedAt: vendorPromoOffer.updatedAt,
        })
        .from(vendorPromoOffer)
        .where(
          and(
            eq(vendorPromoOffer.isActive, true),
            // Période courante : début passée et fin non encore atteinte
            // (comparaison d'instants absolus en UTC).
            vendorPromoOffer.startAt,
            vendorPromoOffer.endAt,
          )
        )
        .orderBy(desc(vendorPromoOffer.createdAt))
        .limit(1)
    )

    if (!offer) return null

    const start = new Date(offer.startAt)
    const end = new Date(offer.endAt)
    if (start > now || end <= now) return null

    return {
      id: offer.id,
      title: offer.title,
      isActive: offer.isActive,
      startAt: start,
      endAt: end,
      durationDays: offer.durationDays,
      createdBy: offer.createdBy,
      createdAt: new Date(offer.createdAt),
      updatedAt: new Date(offer.updatedAt),
    }
  } catch (err) {
    console.error("[promo-offer] getActivePromoOffer error:", err instanceof Error ? err.message : err)
    return null
  }
}

/**
 * Liste toutes les offres globales (admin dashboard).
 */
export async function listPromoOffers(): Promise<PromoOffer[]> {
  try {
    const rows = await withTransientRetry(() =>
      db
        .select({
          id: vendorPromoOffer.id,
          title: vendorPromoOffer.title,
          isActive: vendorPromoOffer.isActive,
          startAt: vendorPromoOffer.startAt,
          endAt: vendorPromoOffer.endAt,
          durationDays: vendorPromoOffer.durationDays,
          createdBy: vendorPromoOffer.createdBy,
          createdAt: vendorPromoOffer.createdAt,
          updatedAt: vendorPromoOffer.updatedAt,
        })
        .from(vendorPromoOffer)
        .orderBy(desc(vendorPromoOffer.createdAt))
    )

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      isActive: r.isActive,
      startAt: new Date(r.startAt),
      endAt: new Date(r.endAt),
      durationDays: r.durationDays,
      createdBy: r.createdBy,
      createdAt: new Date(r.createdAt),
      updatedAt: new Date(r.updatedAt),
    }))
  } catch (err) {
    console.error("[promo-offer] listPromoOffers error:", err instanceof Error ? err.message : err)
    return []
  }
}

/**
 * Calcule la date de fin d'une offre à partir de sa date/heure de début et de
 * sa durée (en jours). Toujours en UTC.
 */
export function computeEndAt(startAt: Date, durationDays: number): Date {
  const end = new Date(startAt.getTime())
  end.setDate(end.getDate() + durationDays)
  return end
}

/**
 * Crée ou met à jour l'offre promotionnelle globale. Réservé à l'administrateur.
 *
 * - Si une offre existe déjà, elle est mise à jour (titre, dates, durée, actif).
 * - Sinon, une nouvelle offre est créée.
 * - La date de fin est toujours recalculée depuis startAt + durationDays.
 */
export async function upsertPromoOffer(params: {
  id?: string
  title: string
  isActive: boolean
  startAt: Date
  durationDays: number
  createdBy: string
}): Promise<{ offer: PromoOffer; created: boolean }> {
  const now = new Date()
  const endAt = computeEndAt(params.startAt, params.durationDays)

  const existing = params.id
    ? await withTransientRetry(() =>
        db.select({ id: vendorPromoOffer.id }).from(vendorPromoOffer).where(eq(vendorPromoOffer.id, params.id!)).limit(1)
      )
    : []

  const values = {
    title: params.title,
    isActive: params.isActive,
    startAt: params.startAt,
    endAt,
    durationDays: params.durationDays,
    updatedAt: now,
  } as Record<string, unknown>

  if (existing.length > 0) {
    const [updated] = await withTransientRetry(() =>
      db
        .update(vendorPromoOffer)
        .set(values)
        .where(eq(vendorPromoOffer.id, params.id!))
        .returning()
    )
    return { offer: mapOffer(updated), created: false }
  }

  const [created] = await withTransientRetry(() =>
    db
      .insert(vendorPromoOffer)
      .values({
        id: params.id ?? crypto.randomUUID(),
        title: params.title,
        isActive: params.isActive,
        startAt: params.startAt,
        endAt,
        durationDays: params.durationDays,
        createdBy: params.createdBy,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
  )
  return { offer: mapOffer(created), created: true }
}

/**
 * Active ou désactive l'offre promotionnelle globale. Réservé à l'admin.
 */
export async function togglePromoOffer(offerId: string, isActive: boolean): Promise<boolean> {
  const now = new Date()
  const [updated] = await withTransientRetry(() =>
    db
      .update(vendorPromoOffer)
      .set({ isActive, updatedAt: now })
      .where(eq(vendorPromoOffer.id, offerId))
      .returning({ id: vendorPromoOffer.id })
  )
  return Boolean(updated)
}

/**
 * Attribue l'offre promotionnelle globale à un vendeur.
 *
 * Règles de sécurité :
 *  - Jamais d'écrasement d'un abonnement payant valide (vendorSubscription actif).
 *  - Pas de double attribution : si un accès promo actif non expiré existe déjà,
 *    on ne crée pas une nouvelle ligne.
 *  - L'attribution est source 'global' et liée à l'offre (traçabilité).
 *
 * Retourne true si l'accès a été attribué, false si déjà couvert.
 */
export async function applyPromoOfferToVendor(params: {
  vendorId: string
  offer: PromoOffer
  grantedBy: string
}): Promise<{ applied: boolean; reason?: string }> {
  const now = new Date()

  // 1. Ne jamais écraser un abonnement payant valide.
  const [sub] = await withTransientRetry(() =>
    db
      .select({
        status: vendorSubscription.status,
        currentPeriodEnd: vendorSubscription.currentPeriodEnd,
      })
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, params.vendorId))
      .limit(1)
  )
  const subEnd = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null
  if (sub?.status === "active" && subEnd && subEnd > now) {
    return { applied: false, reason: "vendeur_deja_abonne_payant" }
  }

  // 2. Pas de double attribution : accès promo actif non expiré déjà présent.
  const [existingPromo] = await withTransientRetry(() =>
    db
      .select({
        id: vendorPromoAccess.id,
        periodEnd: vendorPromoAccess.periodEnd,
        status: vendorPromoAccess.status,
      })
      .from(vendorPromoAccess)
      .where(
        and(
          eq(vendorPromoAccess.vendorId, params.vendorId),
          eq(vendorPromoAccess.status, "active")
        )
      )
      .orderBy(desc(vendorPromoAccess.periodEnd))
      .limit(1)
  )
  const existingEnd = existingPromo?.periodEnd ? new Date(existingPromo.periodEnd) : null
  if (existingPromo && existingEnd && existingEnd > now) {
    return { applied: false, reason: "acces_promo_deja_actif" }
  }

  // 3. Attribution de l'accès promotionnel global.
  const periodEnd = new Date(params.offer.startAt.getTime() + params.offer.durationDays * 24 * 60 * 60 * 1000)
  await withTransientRetry(() =>
    db.insert(vendorPromoAccess).values({
      id: crypto.randomUUID(),
      vendorId: params.vendorId,
      grantedBy: params.grantedBy,
      status: "active",
      periodStart: params.offer.startAt,
      periodEnd,
      durationDays: params.offer.durationDays,
      source: "global",
      offerId: params.offer.id,
      reason: `Offre promotionnelle globale : ${params.offer.title}`,
      createdAt: now,
      updatedAt: now,
    })
  )

  // 4. Notification au vendeur (non bloquante).
  try {
    const [vendor] = await db
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, params.vendorId))
      .limit(1)
    if (vendor) {
      await createNotification({
        userId: params.vendorId,
        type: "system",
        title: "Accès promotionnel offert par GazPoints",
        message: `Vous bénéficiez d'un accès promotionnel à l'espace vendeur offert par GazPoints, valide jusqu'au ${periodEnd.toLocaleDateString("fr-FR", { timeZone: "Africa/Douala" })}.`,
        link: buildNotificationLink("admin", params.vendorId, "profil"),
      })
    }
  } catch {
    // Non bloquant
  }

  return { applied: true }
}

/**
 * Nombre de vendeurs bénéficiaires d'une offre globale (accès actifs ou expirés
 * liés à cette offre).
 */
export async function countOfferBeneficiaries(offerId: string): Promise<number> {
  try {
    const [row] = await withTransientRetry(() =>
      db
        .select({ value: count() })
        .from(vendorPromoAccess)
        .where(and(eq(vendorPromoAccess.offerId, offerId), eq(vendorPromoAccess.source, "global")))
    )
    return Number(row?.value ?? 0)
  } catch {
    return 0
  }
}

/**
 * Liste des vendeurs ayant reçu l'accès via une offre globale.
 */
export async function listOfferBeneficiaries(offerId: string) {
  try {
    return await withTransientRetry(() =>
      db
        .select({
          id: vendorPromoAccess.id,
          vendorId: vendorPromoAccess.vendorId,
          vendorName: user.name,
          vendorEmail: user.email,
          status: vendorPromoAccess.status,
          periodStart: vendorPromoAccess.periodStart,
          periodEnd: vendorPromoAccess.periodEnd,
          durationDays: vendorPromoAccess.durationDays,
          createdAt: vendorPromoAccess.createdAt,
        })
        .from(vendorPromoAccess)
        .innerJoin(user, eq(vendorPromoAccess.vendorId, user.id))
        .where(and(eq(vendorPromoAccess.offerId, offerId), eq(vendorPromoAccess.source, "global")))
        .orderBy(desc(vendorPromoAccess.createdAt))
    )
  } catch {
    return []
  }
}

function mapOffer(row: {
  id: string
  title: string
  isActive: boolean
  startAt: Date | string
  endAt: Date | string
  durationDays: number
  createdBy: string
  createdAt: Date | string
  updatedAt: Date | string
}): PromoOffer {
  return {
    id: row.id,
    title: row.title,
    isActive: row.isActive,
    startAt: row.startAt instanceof Date ? row.startAt : new Date(row.startAt),
    endAt: row.endAt instanceof Date ? row.endAt : new Date(row.endAt),
    durationDays: row.durationDays,
    createdBy: row.createdBy,
    createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt),
  }
}
