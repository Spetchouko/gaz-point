import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { adCampaign, adminAction } from "@/db/schema"
import { and, count, desc, eq, gt, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { invalidatePubliciteCache } from "@/lib/publicite"
import {
  AD_CAMPAIGN_STATUSES,
  computeCampaignStatus,
  inferMediaType,
  isAnyPubliciteSlot,
} from "@/lib/publicite-config"
import { campaignCreateSchema } from "@/lib/publicite-validation"

const MAX_PAGE_SIZE = 100

/**
 * Filtre SQL sur le statut effectif calculé à partir des dates de diffusion.
 * Permet à la liste admin de rester exacte même entre deux exécutions du cron.
 */
function effectiveStatusWhere(status: string, now: Date): SQL {
  if (status === "draft") return eq(adCampaign.status, "draft")
  if (status === "suspended") return eq(adCampaign.status, "suspended")
  const published = inArray(adCampaign.status, ["active", "scheduled"])
  if (status === "expired") {
    return or(
      eq(adCampaign.status, "expired"),
      and(published, isNotNull(adCampaign.endAt), lte(adCampaign.endAt, now))
    ) as SQL
  }
  if (status === "active") {
    return and(
      published,
      or(isNull(adCampaign.startAt), lte(adCampaign.startAt, now)),
      or(isNull(adCampaign.endAt), gt(adCampaign.endAt, now))
    ) as SQL
  }
  // scheduled
  return and(
    published,
    isNotNull(adCampaign.startAt),
    gt(adCampaign.startAt, now),
    or(isNull(adCampaign.endAt), gt(adCampaign.endAt, now))
  ) as SQL
}

function effectiveStatus(
  storedStatus: string,
  startAt: Date | null,
  endAt: Date | null,
  now: Date
) {
  if (storedStatus === "suspended" || storedStatus === "draft") {
    return storedStatus
  }
  return computeCampaignStatus(startAt, endAt, now)
}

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
    console.warn("[admin/publicite] audit log ignoré:", error instanceof Error ? error.message : error)
  }
}

/**
 * GET /api/admin/publicite
 * Liste paginée des campagnes avec filtres statut / emplacement / recherche
 * et compteurs réels d'impressions / clics.
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1)
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, Number.parseInt(searchParams.get("pageSize") ?? "20", 10) || 20)
    )
    const search = (searchParams.get("search") ?? "").trim().slice(0, 100)
    const status = searchParams.get("status") ?? ""
    const slot = searchParams.get("slot") ?? ""

    if (status && !(AD_CAMPAIGN_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: "Statut invalide" }, { status: 400 })
    }
    if (slot && !isAnyPubliciteSlot(slot)) {
      return NextResponse.json({ error: "Slot publicitaire invalide" }, { status: 400 })
    }

    const now = new Date()
    const conditions: SQL[] = []
    if (search) {
      const pattern = `%${search}%`
      conditions.push(
        or(ilike(adCampaign.id, pattern), ilike(adCampaign.linkUrl, pattern)) as SQL
      )
    }
    if (status) conditions.push(effectiveStatusWhere(status, now))
    if (slot) conditions.push(sql`${adCampaign.slotIds} && ARRAY[${slot}]::text[]`)

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const [totalResult] = await db
      .select({ count: count() })
      .from(adCampaign)
      .where(whereClause)
    const total = Number(totalResult?.count ?? 0)

    const items = await db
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
      .where(whereClause)
      .orderBy(desc(adCampaign.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    return NextResponse.json({
      publicites: items.map((item) => ({
        ...item,
        status: effectiveStatus(item.status, item.startAt, item.endAt, now),
        impressions: Number(item.impressions ?? 0),
        clicks: Number(item.clicks ?? 0),
      })),
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    })
  } catch (err) {
    console.error("[admin/publicite GET] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des campagnes" },
      { status: 500 }
    )
  }
}

/**
 * POST /api/admin/publicite
 * Crée une campagne : visuel (image/vidéo), un ou plusieurs slots,
 * URL de redirection, dates de début/fin. Aucun titre ni texte requis.
 */
export async function POST(req: NextRequest) {
  try {
    const staff = await requireModuleApi("publicite")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Corps de requête invalide" }, { status: 400 })
    }

    const parsed = campaignCreateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Données invalides",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      )
    }

    const values = parsed.data
    const now = new Date()
    const startAt = values.startAt ? new Date(values.startAt) : null
    const endAt = values.endAt ? new Date(values.endAt) : null
    const mediaType = values.mediaType ?? inferMediaType(values.image ?? "")
    const status = computeCampaignStatus(startAt, endAt, now)
    const id = randomUUID()

    await db.insert(adCampaign).values({
      id,
      title: null,
      image: (values.image ?? "").trim(),
      mediaType,
      linkUrl: values.linkUrl,
      slotIds: values.slotIds,
      startAt,
      endAt,
      status,
      mode: "full_banner",
      priority: 0,
      displayOrder: 0,
      createdAt: now,
      updatedAt: now,
    })

    await invalidatePubliciteCache()
    await logAdminAction({
      adminId: staff.user.id,
      targetId: id,
      action: "create",
      details: {
        slotIds: values.slotIds,
        mediaType,
        status,
        startAt,
        endAt,
      },
    })

    return NextResponse.json({
      ok: true,
      message: "Campagne créée avec succès",
      publicite: {
        id,
        image: values.image.trim(),
        mediaType,
        linkUrl: values.linkUrl,
        slotIds: values.slotIds,
        status,
        startAt,
        endAt,
      },
    })
  } catch (err) {
    console.error("[admin/publicite POST] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la création de la campagne" },
      { status: 500 }
    )
  }
}
