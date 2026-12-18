import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { publicite, adminAction } from "@/db/schema"
import { eq, desc, ilike, or, and, count } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { z } from "zod"
import { invalidatePubliciteCache } from "@/lib/publicite"
import {
  PUBLICITE_SLOT_VALUES,
  validatePubliciteUrl,
  PUBLICITE_STATUSES,
} from "@/lib/publicite-config"

/**
 * Schéma de validation complet pour le formulaire de création d'annonce.
 * Inclut tous les champs des deux modes.
 */
const publiciteFormSchema = z.object({
  // Champs communs
  title: z.string().max(60).nullable().optional(),
  description: z.string().max(160).nullable().optional(),
  image: z.string().nullable().optional(),
  linkUrl: z.string().nullable().optional().refine((val) => !val || validatePubliciteUrl(val) === null, {
    message: "URL invalide ou protocole non autorisé",
  }),
  slot: z.enum(PUBLICITE_SLOT_VALUES as [string, ...string[]]),
  startAt: z.string().nullable().optional(),
  endAt: z.string().nullable().optional(),
  duration: z.number().int().min(5).max(30).nullable().optional(),
  priority: z.number().int().min(0).max(100).nullable().optional(),
  mode: z.enum(["composed", "full_banner"]),
  status: z.enum(PUBLICITE_STATUSES).optional(),
  // Mode composed - Positionnement titre
  titleHAlign: z.enum(["left", "center", "right"]).default("left"),
  titleVAlign: z.enum(["top", "middle", "bottom"]).default("top"),
  titleFontSize: z.number().int().min(12).max(48).default(28),
  titleColor: z.string().default("#FFFFFF"),
  titleVisible: z.boolean().default(true),
  // Mode composed - Positionnement description
  descHAlign: z.enum(["left", "center", "right"]).default("left"),
  descVAlign: z.enum(["top", "middle", "bottom"]).default("bottom"),
  descFontSize: z.number().int().min(10).max(32).default(18),
  descColor: z.string().default("#FFFFFF"),
  descVisible: z.boolean().default(true),
  // Mode composed - Bouton CTA
  ctaText: z.string().max(30).default("En savoir plus"),
  ctaHAlign: z.enum(["left", "center", "right"]).default("left"),
  ctaVAlign: z.enum(["top", "middle", "bottom"]).default("bottom"),
  ctaBgColor: z.string().default("#22C55E"),
  ctaTextColor: z.string().default("#FFFFFF"),
  ctaVisible: z.boolean().default(true),
  // Mode composed - Global
  backgroundOverlay: z.string().default("rgba(0,0,0,0.35)"),
  imageFit: z.enum(["cover", "contain"]).default("cover"),
  // Compatibilité anciens champs
  textAlign: z.enum(["left", "center", "right"]).default("left"),
  textColor: z.string().default("#FFFFFF"),
  titlePosition: z.string().default("top-left"),
  descriptionPosition: z.string().default("bottom-left"),
  // Mode full_banner
  campaignName: z.string().max(60).nullable().optional(),
}).refine((data) => {
  // Validation croisée : si composed, title requis ; si full_banner, campaignName requis
  if (data.mode === "composed" && (!data.title || !data.title.trim())) {
    return false
  }
  if (data.mode === "full_banner" && (!data.campaignName || !data.campaignName?.trim())) {
    return false
  }
  // Validation croisée : date de fin doit être postérieure à la date de début
  if (data.startAt && data.endAt) {
    const startMs = new Date(data.startAt).getTime()
    const endMs = new Date(data.endAt).getTime()
    if (endMs <= startMs) {
      return false
    }
  }
  return true
}, {
  message: "La date de fin doit être postérieure à la date de début",
  path: ["endAt"],
})

type PubliciteFormValues = z.infer<typeof publiciteFormSchema>

/**
 * GET /api/admin/publicite
 * Liste les annonces avec filtres (statut, emplacement, recherche).
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const page = parseInt(searchParams.get("page") ?? "1", 10) || 1
    const pageSize = parseInt(searchParams.get("pageSize") ?? "20", 10) || 1
    const search = searchParams.get("search") ?? ""
    const status = searchParams.get("status") ?? ""
    const slot = searchParams.get("slot") ?? ""

    const conditions = []

    if (search) {
      conditions.push(
        or(ilike(publicite.title, `%${search}%`), ilike(publicite.description, `%${search}%`))
      )
    }
    if (status) {
      conditions.push(eq(publicite.status, status))
    }
    if (slot) {
      conditions.push(eq(publicite.slot, slot))
    }

    const [totalResult] = await db
      .select({ count: count() })
      .from(publicite)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .catch(() => [{ count: 0 }])

    const total = totalResult.count ?? 0

    const includeImage = searchParams.get("includeImage") === "1"

    const items = await db
      .select({
        id: publicite.id,
        title: publicite.title,
        description: publicite.description,
        slot: publicite.slot,
        status: publicite.status,
        startAt: publicite.startAt,
        endAt: publicite.endAt,
        duration: publicite.duration,
        mode: publicite.mode,
        priority: publicite.priority,
        displayOrder: publicite.displayOrder,
        ...(includeImage ? { image: publicite.image } : {}),
      })
      .from(publicite)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(publicite.createdAt))
      .limit(Math.max(pageSize, 1))
      .offset((page - 1) * pageSize)

    return NextResponse.json({
      publicites: items,
      pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    })
  } catch (err) {
    console.error("[admin/publicite GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des annonces" },
      { status: 500 }
    )
  }
}

/**
 * POST /api/admin/publicite
 * Crée une annonce publicitaire avec tous les champs.
 */
export async function POST(req: NextRequest) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const body = (await req.json().catch(() => null)) as PubliciteFormValues | null

    if (!body) {
      return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 })
    }

    // Validation avec Zod
    const result = publiciteFormSchema.safeParse(body)
    if (!result.success) {
      return NextResponse.json(
        { error: "Données invalides", details: result.error.format() },
        { status: 400 }
      )
    }

    const values = result.data

    // RÈGLE MÉTIER : une publicité nouvellement créée doit avoir une image
    if (!values.image || values.image === "") {
      return NextResponse.json(
        { error: "Une image est requise pour créer une publicité" },
        { status: 400 }
      )
    }

    // Déduire le statut effectif si non fourni
    let status: string
    if (values.status) {
      status = values.status
    } else {
      const now = new Date()
      const startMs = values.startAt ? new Date(values.startAt).getTime() : 0
      const endMs = values.endAt ? new Date(values.endAt).getTime() : 0
      const nowMs = now.getTime()
      if (startMs > nowMs) status = "scheduled"
      else if (endMs > 0 && endMs <= nowMs) status = "expired"
      else status = "active"
    }

    // RÈGLE MÉTIER : maximum 4 publicités actives simultanément par slot
    if (status === "active") {
      const [activeCountRow] = await db
        .select({ count: count() })
        .from(publicite)
        .where(
          and(
            eq(publicite.slot, values.slot),
            eq(publicite.status, "active")
          )
        )
      const activeCount = Number(activeCountRow?.count ?? 0)
      if (activeCount >= 4) {
        return NextResponse.json(
          {
            error: "Limite de publicités actives atteinte",
            details: `Le slot "${values.slot}" compte déjà 4 publicités actives. Mettez-en une en pause ou supprimez-en une avant d'en publier une nouvelle.`,
          },
          { status: 400 }
        )
      }
    }

    // Validation mode full_banner : campaignName requis
    if (values.mode === "full_banner" && (!values.campaignName || !values.campaignName.trim())) {
      return NextResponse.json({ error: "Le nom de la campagne est requis en mode bannière complète" }, { status: 400 })
    }

    const id = crypto.randomUUID()

    // Préparer les données d'insertion selon le mode
    const insertData: Record<string, unknown> = {
      id,
      title: values.mode === "full_banner" ? (values.campaignName ?? "") : (values.title ?? ""),
      description: values.mode === "composed" ? values.description : null,
      image: values.image ?? null,
      linkUrl: values.linkUrl ?? null,
      slot: values.slot,
      status,
      startAt: values.startAt ? new Date(values.startAt) : null,
      endAt: values.endAt ? new Date(values.endAt) : null,
      duration: values.mode === "composed" ? (values.duration ?? 8) : null,
      priority: values.priority ?? 0,
      displayOrder: 0,
      mode: values.mode,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    // Champs mode composed - Nouveaux champs de positionnement
    if (values.mode === "composed") {
      insertData.titleHAlign = values.titleHAlign
      insertData.titleVAlign = values.titleVAlign
      insertData.titleFontSize = values.titleFontSize
      insertData.titleColor = values.titleColor
      insertData.titleVisible = values.titleVisible
      insertData.descHAlign = values.descHAlign
      insertData.descVAlign = values.descVAlign
      insertData.descFontSize = values.descFontSize
      insertData.descColor = values.descColor
      insertData.descVisible = values.descVisible
      insertData.ctaText = values.ctaText
      insertData.ctaHAlign = values.ctaHAlign
      insertData.ctaVAlign = values.ctaVAlign
      insertData.ctaBgColor = values.ctaBgColor
      insertData.ctaTextColor = values.ctaTextColor
      insertData.ctaVisible = values.ctaVisible
      insertData.backgroundOverlay = values.backgroundOverlay
      insertData.imageFit = values.imageFit
      // Compatibilité anciens champs
      insertData.textAlign = values.textAlign
      insertData.textColor = values.textColor
      insertData.titlePosition = values.titlePosition
      insertData.descriptionPosition = values.descriptionPosition
    }

    // Champs mode full_banner
    if (values.mode === "full_banner") {
      insertData.campaignName = values.campaignName ?? values.title
    }

    await db.insert(publicite).values(insertData as unknown as typeof publicite.$inferInsert)

    // Invalider le cache publicités
    await invalidatePubliciteCache()

    // Traçabilité
    try {
      await db.insert(adminAction).values({
        id: crypto.randomUUID(),
        adminId: admin.id,
        targetType: "publicite",
        targetId: id,
        action: "create",
        details: JSON.stringify({
          title: insertData.title,
          slot: values.slot,
          status,
          mode: values.mode,
        }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // ignore
    }

    return NextResponse.json({
      ok: true,
      message: "Annonce créée avec succès",
      publicite: { id, title: insertData.title as string, slot: values.slot, status, mode: values.mode },
    })
  } catch (err) {
    console.error("[admin/publicite POST] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la création de l'annonce" },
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
  { params }: { params: Promise<{ id?: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await params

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

    const body = (await req.json().catch(() => null)) as Partial<PubliciteFormValues> | null

    if (!body) {
      return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 })
    }

    // Validation partielle avec Zod
    const result = publiciteFormSchema.partial().safeParse(body)
    if (!result.success) {
      return NextResponse.json(
        { error: "Données invalides", details: result.error.format() },
        { status: 400 }
      )
    }

    const updates = result.data

    const existingMode = existing.mode
    const mode = updates.mode ?? existingMode

    // Validation mode full_banner
    if (mode === "full_banner" && updates.campaignName !== undefined) {
      if (!updates.campaignName || !updates.campaignName.trim()) {
        return NextResponse.json({ error: "Le nom de la campagne est requis en mode bannière complète" }, { status: 400 })
      }
    }

    // Mettre à jour uniquement les champs fournis
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    }

    // Titre / campaignName selon le mode
    if (mode === "full_banner") {
      if (updates.campaignName !== undefined && updates.campaignName !== "") updateData.title = updates.campaignName
      else if (updates.title !== undefined) updateData.title = updates.title
    } else {
      if (updates.title !== undefined) updateData.title = updates.title
    }

    if (updates.description !== undefined) updateData.description = updates.description
    if (updates.image !== undefined) updateData.image = updates.image
    if (updates.linkUrl !== undefined) updateData.linkUrl = updates.linkUrl ?? null
    if (updates.slot !== undefined) updateData.slot = updates.slot
    if (updates.status !== undefined && PUBLICITE_STATUSES.includes(updates.status)) {
      updateData.status = updates.status
    }
    if (updates.startAt !== undefined) updateData.startAt = updates.startAt ? new Date(updates.startAt) : null
    if (updates.endAt !== undefined) updateData.endAt = updates.endAt ? new Date(updates.endAt) : null
    if (updates.duration !== undefined) updateData.duration = updates.duration
    if (updates.priority !== undefined) updateData.priority = updates.priority
    if (updates.mode !== undefined) updateData.mode = updates.mode

    // Champs mode composed - Nouveaux champs de positionnement
    if (mode === "composed" || existingMode === "composed") {
      if (updates.titleHAlign !== undefined) updateData.titleHAlign = updates.titleHAlign
      if (updates.titleVAlign !== undefined) updateData.titleVAlign = updates.titleVAlign
      if (updates.titleFontSize !== undefined) updateData.titleFontSize = updates.titleFontSize
      if (updates.titleColor !== undefined) updateData.titleColor = updates.titleColor
      if (updates.titleVisible !== undefined) updateData.titleVisible = updates.titleVisible
      if (updates.descHAlign !== undefined) updateData.descHAlign = updates.descHAlign
      if (updates.descVAlign !== undefined) updateData.descVAlign = updates.descVAlign
      if (updates.descFontSize !== undefined) updateData.descFontSize = updates.descFontSize
      if (updates.descColor !== undefined) updateData.descColor = updates.descColor
      if (updates.descVisible !== undefined) updateData.descVisible = updates.descVisible
      if (updates.ctaText !== undefined) updateData.ctaText = updates.ctaText
      if (updates.ctaHAlign !== undefined) updateData.ctaHAlign = updates.ctaHAlign
      if (updates.ctaVAlign !== undefined) updateData.ctaVAlign = updates.ctaVAlign
      if (updates.ctaBgColor !== undefined) updateData.ctaBgColor = updates.ctaBgColor
      if (updates.ctaTextColor !== undefined) updateData.ctaTextColor = updates.ctaTextColor
      if (updates.ctaVisible !== undefined) updateData.ctaVisible = updates.ctaVisible
      if (updates.backgroundOverlay !== undefined) updateData.backgroundOverlay = updates.backgroundOverlay
      if (updates.imageFit !== undefined) updateData.imageFit = updates.imageFit
      // Compatibilité anciens champs
      if (updates.textAlign !== undefined) updateData.textAlign = updates.textAlign
      if (updates.textColor !== undefined) updateData.textColor = updates.textColor
      if (updates.titlePosition !== undefined) updateData.titlePosition = updates.titlePosition
      if (updates.descriptionPosition !== undefined) updateData.descriptionPosition = updates.descriptionPosition
    }

    // Champs mode full_banner
    if (mode === "full_banner" && updates.campaignName !== undefined) {
      updateData.campaignName = updates.campaignName
    }

    await db.update(publicite).set(updateData).where(eq(publicite.id, id))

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
          title: updateData.title,
          slot: updateData.slot,
          status: updateData.status,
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
        title: (updateData.title ?? existing.title) as string,
        slot: (updateData.slot ?? existing.slot) as string,
        status: (updateData.status ?? existing.status) as string,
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
  { params }: { params: Promise<{ id?: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await params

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