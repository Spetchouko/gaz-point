import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { publicite, adminAction } from "@/db/schema"
import { eq, desc, ilike, or, and, count } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { z } from "zod"
import { invalidatePubliciteCache } from "@/lib/publicite"

/**
 * Schéma de validation simplifié pour le formulaire de création d'annonce.
 * Ne contient que les champs essentiels requis.
 */
const publiciteFormSchema = z.object({
  title: z.string().min(1).max(60),
  description: z.string().max(160).optional(),
  image: z.string().optional(),
  linkUrl: z.string().url().optional().or(z.string().optional()),
  slot: z.string().default("home_hero"),
  startAt: z.string().optional(),
  endAt: z.string().optional(),
  duration: z.number().int().min(5).max(30).optional().nullable(),
  mode: z.enum(["composed", "full_banner"]),
  status: z.string().optional(),
})

/**
 * Type simplifié des valeurs attendues.
 */
type PubliciteFormValues = z.infer<typeof publiciteFormSchema>;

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

    const items = await db
      .select({
        id: publicite.id,
        title: publicite.title,
        description: publicite.description,
        image: publicite.image,
        slot: publicite.slot,
        status: publicite.status,
        startAt: publicite.startAt,
        endAt: publicite.endAt,
        duration: publicite.duration,
        mode: publicite.mode,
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
 * Crée une annonce publicitaire avec les champs essentiels.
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

    // Déduire le statut effectif si non fourni
    let status = values.status
    if (!status) {
      const now = new Date()
      const startMs = values.startAt ? new Date(values.startAt).getTime() : 0
      const endMs = values.endAt ? new Date(values.endAt).getTime() : 0
      const nowMs = now.getTime()
      if (startMs > nowMs) status = "scheduled"
      else if (endMs > 0 && endMs <= nowMs) status = "expired"
      else status = "active"
    }

    const id = crypto.randomUUID()

    // Préparer les données d'insertion
    const insertData = {
      id,
      title: values.title,
      description: values.description ?? null,
      image: values.image ?? null,
      slot: values.slot,
      status,
      startAt: values.startAt ? new Date(values.startAt) : null,
      endAt: values.endAt ? new Date(values.endAt) : null,
      duration: values.duration ?? 8,
      mode: values.mode,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    await db.insert(publicite).values(insertData)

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
        details: JSON.stringify({ title: values.title, slot: values.slot, status, mode: values.mode }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // ignore
    }

    return NextResponse.json({
      ok: true,
      message: "Annonce créée avec succès",
      publicite: { id, title: values.title, slot: values.slot, status, mode: values.mode },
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
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await params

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

    const body = (await req.json().catch(() => null)) as PubliciteFormValues | null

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

    // Mettre à jour uniquement les champs fournis
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    }

    if (updates.title !== undefined) updateData.title = updates.title
    if (updates.description !== undefined) updateData.description = updates.description
    if (updates.image !== undefined) updateData.image = updates.image
    if (updates.linkUrl !== undefined) updateData.linkUrl = updates.linkUrl ?? null
    if (updates.slot !== undefined) updateData.slot = updates.slot
    if (updates.status !== undefined) updateData.status = updates.status
    if (updates.startAt !== undefined) updateData.startAt = updates.startAt ? new Date(updates.startAt) : null
    if (updates.endAt !== undefined) updateData.endAt = updates.endAt ? new Date(updates.endAt) : null
    if (updates.duration !== undefined) updateData.duration = updates.duration
    if (updates.mode !== undefined) updateData.mode = updates.mode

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
        title: updateData.title ?? existing.title,
        slot: updateData.slot ?? existing.slot,
        status: updateData.status ?? existing.status,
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
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await params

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