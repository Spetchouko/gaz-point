import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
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
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 })
    }
    const item = await loadCampaign(id)
    if (!item) {
      return NextResponse.json({ error: "Campagne introuvable" }, { status: 404 })
    }
    return NextResponse.json({ publicite: item })
  } catch (err) {
    console.error("[admin/publicite/[id] GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération de la campagne" },
      { status: 500 }
    )
  }
}

/** PATCH /api/admin/publicite/[id] — édition ou suspend/reactivate */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 })
    }
    const existing = await loadCampaign(id)
    if (!existing) {
      return NextResponse.json({ error: "Campagne introuvable" }, { status: 404 })
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 })
    }
    const parsed = campaignUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Données invalides", details: parsed.error.flatten().fieldErrors },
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
        return NextResponse.json({ error: mediaError }, { status: 400 })
      }
    }

    const startAt = toOptionalDate(values.startAt)
    const endAt = toOptionalDate(values.endAt)
    const nextStartAt = startAt === undefined ? existing.startAt : startAt
    const nextEndAt = endAt === undefined ? existing.endAt : endAt

    if (nextStartAt && nextEndAt && nextEndAt.getTime() <= nextStartAt.getTime()) {
      return NextResponse.json(
        { error: "La date de fin doit être postérieure à la date de début" },
        { status: 400 }
      )
    }

    const nextLinkUrl = toOptionalUrl(values.linkUrl)
    const mode = existing.mode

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
    await db
      .update(adCampaign)
      .set({
        image: nextImage,
        mediaType: nextMediaType,
        linkUrl: nextLinkUrl === undefined ? existing.linkUrl : nextLinkUrl,
        slotIds: values.slotIds ?? existing.slotIds,
        startAt: nextStartAt,
        endAt: nextEndAt,
        status: nextStatus,
        mode,
        updatedAt,
      })
      .where(eq(adCampaign.id, id))

    await invalidatePubliciteCache()
    await logAdminAction({
      adminId: staff.user.id,
      targetId: id,
      action: values.action ?? "update",
      details: {
        status: nextStatus,
        slotIds: values.slotIds ?? existing.slotIds,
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
    console.error("[admin/publicite/[id] PATCH] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la modification de la campagne" },
      { status: 500 }
    )
  }
}

/** DELETE /api/admin/publicite/[id] */
export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 })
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
    await invalidatePubliciteCache()
    await logAdminAction({
      adminId: staff.user.id,
      targetId: id,
      action: "delete",
      details: { id },
    })

    return NextResponse.json({ ok: true, message: "Campagne supprimée" })
  } catch (err) {
    console.error("[admin/publicite/[id] DELETE] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la suppression de la campagne" },
      { status: 500 }
    )
  }
}
