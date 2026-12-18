import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { publicite, adminAction } from "@/db/schema"
import { eq, and, count } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { invalidatePubliciteCache } from "@/lib/publicite"
import {
  PUBLICITE_STATUSES,
  isPubliciteSlot,
  validatePubliciteTitle,
  validatePubliciteDescription,
  validatePubliciteImage,
  validatePubliciteDuration,
  validatePublicitePriority,
  validatePubliciteDisplayOrder,
  validatePubliciteUrl,
} from "@/lib/publicite-config"

/**
 * GET /api/admin/publicite/[id]
 * Récupère une annonce publicitaire complète avec tous ses champs.
 */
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

    const { searchParams } = new URL(_req.url)
    const includeImage = searchParams.get("includeImage") === "1"

    const [item] = await db
      .select({
        id: publicite.id,
        title: publicite.title,
        description: publicite.description,
        // image retirée par défaut ; incluse uniquement si `includeImage=1`
        ...(includeImage ? { image: publicite.image } : {}),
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
        updatedAt: publicite.updatedAt,
      })
      .from(publicite)
      .where(eq(publicite.id, id))
      .limit(1)

    if (!item) {
      return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 })
    }

    return NextResponse.json({ publicite: item })
  } catch (err) {
    console.error("[admin/publicite/[id] GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération de l'annonce" },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/admin/publicite/[id]
 * Modifie une annonce publicitaire.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 })
    }

    const [existing] = await db
      .select({
        id: publicite.id,
        title: publicite.title,
        status: publicite.status,
        slot: publicite.slot,
        mode: publicite.mode,
      })
      .from(publicite)
      .where(eq(publicite.id, id))
      .limit(1)

    if (!existing) {
      return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 })
    }

    const body = (await req.json().catch(() => null)) as {
      title?: string
      description?: string | null
      image?: string | null
      price?: number | null
      priceLabel?: string | null
      location?: string | null
      phone?: string | null
      linkUrl?: string | null
      slot?: string
      status?: string
      mode?: "composed" | "full_banner"
      startAt?: string | null
      endAt?: string | null
      duration?: number | null
      priority?: number | null
      displayOrder?: number | null
      // Champs pour mode "composed"
      textAlign?: "left" | "center" | "right"
      textColor?: string
      backgroundOverlay?: string
      imageFit?: "cover" | "contain"
      titlePosition?: string
      descriptionPosition?: string
      // Pour mode "full_banner"
      campaignName?: string
    } | null

    if (!body) {
      return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 })
    }

    const existingMode = existing.mode === "full_banner" ? "full_banner" : "composed"
    const mode = body.mode === "full_banner" ? "full_banner" : existingMode

    // Validation selon le mode
    if (mode === "full_banner") {
      if (body.campaignName !== undefined) {
        if (!body.campaignName || !body.campaignName.trim()) {
          return NextResponse.json({ error: "Le nom de la campagne est requis" }, { status: 400 })
        }
        if (body.campaignName.length > 60) {
          return NextResponse.json({ error: "Le nom de la campagne ne doit pas dépasser 60 caractères" }, { status: 400 })
        }
      }
    } else {
      if (body.title !== undefined) {
        const titleError = validatePubliciteTitle(body.title)
        if (titleError) {
          return NextResponse.json({ error: titleError }, { status: 400 })
        }
      }
    }

    if (body.description !== undefined) {
      const descError = validatePubliciteDescription(body.description ?? "")
      if (descError) {
        return NextResponse.json({ error: descError }, { status: 400 })
      }
    }

    if (body.image !== undefined) {
      const imgValidation = validatePubliciteImage(body.image)
      if (imgValidation) {
        return NextResponse.json({ error: imgValidation }, { status: 400 })
      }
    }

    if (body.linkUrl !== undefined && body.linkUrl) {
      const urlError = validatePubliciteUrl(body.linkUrl)
      if (urlError) {
        return NextResponse.json({ error: urlError }, { status: 400 })
      }
    }

    const durationError = validatePubliciteDuration(body.duration)
    if (durationError) {
      return NextResponse.json({ error: durationError }, { status: 400 })
    }

    const priorityError = validatePublicitePriority(body.priority)
    if (priorityError) {
      return NextResponse.json({ error: priorityError }, { status: 400 })
    }

    const displayOrderError = validatePubliciteDisplayOrder(body.displayOrder)
    if (displayOrderError) {
      return NextResponse.json({ error: displayOrderError }, { status: 400 })
    }

    // Validation champs mode composed
    if (body.mode === "composed" || existingMode === "composed") {
      if (body.textAlign && !["left", "center", "right"].includes(body.textAlign)) {
        return NextResponse.json({ error: "Alignement de texte invalide" }, { status: 400 })
      }
      if (body.imageFit && !["cover", "contain"].includes(body.imageFit)) {
        return NextResponse.json({ error: "Ajustement d'image invalide" }, { status: 400 })
      }
    }

    const slot = body.slot !== undefined && isPubliciteSlot(body.slot) ? body.slot : existing.slot

    // RÈGLE MÉTIER : maximum 4 publicités actives simultanément par slot
    const targetStatus = body.status !== undefined ? body.status : existing.status
    if (targetStatus === "active") {
      const [activeCountRow] = await db
        .select({ count: count() })
        .from(publicite)
        .where(
          and(
            eq(publicite.slot, slot),
            eq(publicite.status, "active")
          )
        )
      const alreadyActiveInSlot = existing.status === "active" && existing.slot === slot
      const activeCount = Number(activeCountRow?.count ?? 0) - (alreadyActiveInSlot ? 1 : 0)
      if (activeCount >= 4) {
        return NextResponse.json(
          {
            error: "Limite de publicités actives atteinte",
            details: `Le slot "${slot}" compte déjà 4 publicités actives. Mettez-en une en pause ou supprimez-en une avant d'en publier une nouvelle.`,
          },
          { status: 400 }
        )
      }
    }

    const updates: Record<string, unknown> = {}
    if (mode === "full_banner" && body.campaignName !== undefined && body.campaignName !== "") updates.title = body.campaignName
    if (mode === "composed" && body.title !== undefined) updates.title = body.title
    if (body.description !== undefined) updates.description = body.description
    if (body.image !== undefined) updates.image = body.image
    if (body.price !== undefined) updates.price = body.price
    if (body.priceLabel !== undefined) updates.priceLabel = body.priceLabel
    if (body.location !== undefined) updates.location = body.location
    if (body.phone !== undefined) updates.phone = body.phone
    if (body.linkUrl !== undefined) updates.linkUrl = body.linkUrl || null
    if (body.slot !== undefined) updates.slot = slot
    if (body.status !== undefined && PUBLICITE_STATUSES.includes(body.status as (typeof PUBLICITE_STATUSES)[number])) {
      updates.status = body.status
    }
    if (body.startAt !== undefined) updates.startAt = body.startAt ? new Date(body.startAt) : null
    if (body.endAt !== undefined) updates.endAt = body.endAt ? new Date(body.endAt) : null
    if (body.duration !== undefined) updates.duration = body.duration
    if (body.priority !== undefined) updates.priority = body.priority
    if (body.displayOrder !== undefined) updates.displayOrder = body.displayOrder
    if (body.mode !== undefined) updates.mode = body.mode
    // Champs mode composed
    if (body.textAlign !== undefined) updates.textAlign = body.textAlign
    if (body.textColor !== undefined) updates.textColor = body.textColor
    if (body.backgroundOverlay !== undefined) updates.backgroundOverlay = body.backgroundOverlay
    if (body.imageFit !== undefined) updates.imageFit = body.imageFit
    if (body.titlePosition !== undefined) updates.titlePosition = body.titlePosition
    if (body.descriptionPosition !== undefined) updates.descriptionPosition = body.descriptionPosition
    updates.updatedAt = new Date()

    await db.update(publicite).set(updates).where(eq(publicite.id, id))

    // Invalider le cache publicités
    await invalidatePubliciteCache()

    // Traçabilité
    try {
      await db.insert(adminAction).values({
        id: crypto.randomUUID(),
        adminId: admin.id,
        targetType: "publicite",
        targetId: id,
        action: "update",
        details: JSON.stringify({
          title: updates.title,
          slot: updates.slot,
          status: updates.status,
        }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // ignore
    }

    return NextResponse.json({
      ok: true,
      message: "Annonce mise à jour avec succès",
      publicite: {
        id,
        title: (updates.title ?? existing.title) as string,
        slot: (updates.slot ?? existing.slot) as string,
        status: (updates.status ?? existing.status) as string,
      },
    })
  } catch (err) {
    console.error("[admin/publicite/[id] PATCH] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la modification de l'annonce" },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/admin/publicite/[id]
 * Supprime une annonce publicitaire.
 */
export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await context.params
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 })
    }

    const [existing] = await db
      .select({ id: publicite.id, title: publicite.title })
      .from(publicite)
      .where(eq(publicite.id, id))
      .limit(1)

    if (!existing) {
      return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 })
    }

    await db.delete(publicite).where(eq(publicite.id, id))

    // Invalider le cache publicités
    await invalidatePubliciteCache()

    // Traçabilité
    try {
      await db.insert(adminAction).values({
        id: crypto.randomUUID(),
        adminId: admin.id,
        targetType: "publicite",
        targetId: id,
        action: "delete",
        details: JSON.stringify({ title: existing.title }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // ignore
    }

    return NextResponse.json({
      ok: true,
      message: "Annonce supprimée avec succès",
    })
  } catch (err) {
    console.error("[admin/publicite/[id] DELETE] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la suppression de l'annonce" },
      { status: 500 }
    )
  }
}