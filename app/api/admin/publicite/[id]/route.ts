import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { db, getNeonSql } from "@/db"
import { adCampaign, adminAction } from "@/db/schema"
import { eq, sql } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { invalidatePubliciteCache } from "@/lib/publicite"
import {
  computeCampaignStatus,
  inferMediaType,
  validateMediaValue,
  type AdCampaignStatus,
  type AdMediaType,
} from "@/lib/publicite-config"
import {
  campaignUpdateSchema,
  toOptionalDate,
  toOptionalUrl,
} from "@/lib/publicite-validation"
import { logPubliciteApiError, publiciteApiErrorResponse } from "@/lib/publicite-api-errors"

async function logAdminAction(input: {
  adminId: string
  targetId: string
  action: string
  details: unknown
}) {
  try {
    await db.insert(adminAction).values({
      id: randomUUID(),
      adminId: input.adminId,
      targetType: "publicite",
      targetId: input.targetId,
      action: input.action,
      details: JSON.stringify(input.details),
      ipAddress: null,
      userAgent: null,
    })
  } catch (error) {
    console.warn(
      "[admin/publicite/[id]] audit log ignoré:",
      error instanceof Error ? error.message : error
    )
  }
}

async function loadCampaign(id: string) {
  const [item] = await db
    .select({
      id: adCampaign.id,
      image: adCampaign.image,
      mediaType: adCampaign.mediaType,
      linkUrl: adCampaign.linkUrl,
      slotIds: adCampaign.slotIds,
      status: adCampaign.status,
      mode: adCampaign.mode,
      priority: adCampaign.priority,
      displayOrder: adCampaign.displayOrder,
      startAt: adCampaign.startAt,
      endAt: adCampaign.endAt,
      createdAt: adCampaign.createdAt,
      updatedAt: adCampaign.updatedAt,
      impressions: sql<number>`(
        select count(*)::int from publicite_event e
        where e.publicite_id = ${adCampaign.id} and e.event_type = 'impression'
      )`,
      clicks: sql<number>`(
        select count(*)::int from publicite_event e
        where e.publicite_id = ${adCampaign.id} and e.event_type = 'click'
      )`,
    })
    .from(adCampaign)
    .where(eq(adCampaign.id, id))
    .limit(1)
  return item ?? null
}

/** GET /api/admin/publicite/[id] */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const route = "admin/publicite/[id] GET"
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "Identifiant de campagne manquant" }, { status: 400 })
    }
    const item = await loadCampaign(id)
    if (!item) {
      return NextResponse.json({ error: "Campagne introuvable" }, { status: 404 })
    }
    return NextResponse.json({ publicite: item })
  } catch (err) {
    logPubliciteApiError(route, err)
    const safe = publiciteApiErrorResponse(route, err, "Erreur lors de la récupération de la campagne.")
    return NextResponse.json(safe.body, { status: safe.status })
  }
}

/** PATCH /api/admin/publicite/[id] — édition ou suspend/reactivate */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const route = "admin/publicite/[id] PATCH"
  let body: unknown = null
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "Identifiant de campagne manquant" }, { status: 400 })
    }
    const existing = await loadCampaign(id)
    if (!existing) {
      return NextResponse.json({ error: "Campagne introuvable" }, { status: 404 })
    }

    body = await req.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 })
    }
    const parsed = campaignUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Données invalides. Vérifiez les champs du formulaire.",
          code: "VALIDATION_ERROR",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      )
    }
    const values = parsed.data

    const nextImage = values.image !== undefined ? values.image.trim() : existing.image
    const nextMediaType: AdMediaType =
      values.mediaType !== undefined && values.mediaType !== null
        ? values.mediaType
        : values.image !== undefined
          ? inferMediaType(values.image)
          : (existing.mediaType as AdMediaType)

    if (nextImage) {
      const mediaError = validateMediaValue(nextImage, nextMediaType)
      if (mediaError) {
        return NextResponse.json({ error: mediaError, code: "INVALID_MEDIA" }, { status: 400 })
      }
    }

    const startAt = toOptionalDate(values.startAt)
    const endAt = toOptionalDate(values.endAt)
    const nextStartAt = startAt === undefined ? existing.startAt : startAt
    const nextEndAt = endAt === undefined ? existing.endAt : endAt

    if (nextStartAt && nextEndAt && nextEndAt.getTime() <= nextStartAt.getTime()) {
      return NextResponse.json(
        { error: "La date de fin doit être postérieure à la date de début." },
        { status: 400 }
      )
    }

    const nextLinkUrl = toOptionalUrl(values.linkUrl)
    const mode = existing.mode
    const nextSlotIds = (values.slotIds ?? existing.slotIds ?? []).filter((s): s is string => typeof s === "string")

    let nextStatus: AdCampaignStatus
    if (values.action === "suspend") {
      nextStatus = "suspended"
    } else if (values.action === "reactivate") {
      nextStatus = computeCampaignStatus(nextStartAt, nextEndAt)
    } else if (existing.status === "suspended") {
      nextStatus = "suspended"
    } else if (existing.status === "draft") {
      nextStatus = "draft"
    } else {
      nextStatus = computeCampaignStatus(nextStartAt, nextEndAt)
    }

    const updatedAt = new Date()
    const nextLink = nextLinkUrl === undefined ? existing.linkUrl : nextLinkUrl
    const slotIdsArray = `{${nextSlotIds.map((s) => '"' + s.replace(/["\\]/g, "") + '"').join(",")}}`
    const neon = getNeonSql()
    const statements = [
      neon`UPDATE ad_campaign
           SET image = ${nextImage}, media_type = ${nextMediaType}, link_url = ${nextLink ?? null},
               slot_ids = ${slotIdsArray}::text[], start_at = ${nextStartAt}, end_at = ${nextEndAt},
               status = ${nextStatus}, mode = ${mode}, updated_at = ${updatedAt}
           WHERE id = ${id}`,
      neon`DELETE FROM ad_campaign_slot WHERE campaign_id = ${id}`,
      ...nextSlotIds.map(
        (slotId) =>
          neon`INSERT INTO ad_campaign_slot (campaign_id, slot_id, created_at)
               VALUES (${id}, ${slotId}, ${updatedAt})
               ON CONFLICT (campaign_id, slot_id) DO NOTHING`
      ),
    ]
    await neon.transaction(statements)

    try { await invalidatePubliciteCache() } catch (cacheError) { console.warn("[admin/publicite/[id] PATCH] cache invalidation failed:", cacheError) }
    await logAdminAction({
      adminId: staff.user.id,
      targetId: id,
      action: values.action ?? "update",
      details: {
        status: nextStatus,
        slotIds: nextSlotIds,
        mediaType: nextMediaType,
        startAt: nextStartAt,
        endAt: nextEndAt,
      },
    })

    const updated = await loadCampaign(id)
    return NextResponse.json({
      ok: true,
      message:
        values.action === "suspend"
          ? "Campagne suspendue"
          : values.action === "reactivate"
            ? "Campagne réactivée"
            : "Campagne mise à jour",
      publicite: updated,
    })
  } catch (err) {
    const bodyObj = (body && typeof body === "object" ? (body as Record<string, unknown>) : null)
    logPubliciteApiError(route, err, { slotIds: bodyObj?.slotIds, hasImage: bodyObj?.image !== undefined })
    const safe = publiciteApiErrorResponse(route, err, "Impossible de modifier la campagne pour le moment. Réessayez.")
    return NextResponse.json(safe.body, { status: safe.status })
  }
}

/** DELETE /api/admin/publicite/[id] */
export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const route = "admin/publicite/[id] DELETE"
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "Identifiant de campagne manquant" }, { status: 400 })
    }
    const existing = await db
      .select({ id: adCampaign.id })
      .from(adCampaign)
      .where(eq(adCampaign.id, id))
      .limit(1)
    if (existing.length === 0) {
      return NextResponse.json({ error: "Campagne introuvable" }, { status: 404 })
    }

    await db.delete(adCampaign).where(eq(adCampaign.id, id))
    try { await invalidatePubliciteCache() } catch (cacheError) { console.warn("[admin/publicite/[id] DELETE] cache invalidation failed:", cacheError) }
    await logAdminAction({
      adminId: staff.user.id,
      targetId: id,
      action: "delete",
      details: { id },
    })

    return NextResponse.json({ ok: true, message: "Campagne supprimée" })
  } catch (err) {
    logPubliciteApiError(route, err)
    const safe = publiciteApiErrorResponse(route, err, "Impossible de supprimer la campagne pour le moment.")
    return NextResponse.json(safe.body, { status: safe.status })
  }
}
