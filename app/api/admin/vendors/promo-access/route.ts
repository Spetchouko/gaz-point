import { NextResponse } from "next/server"
import { db } from "@/db"
import { vendorPromoAccess, user } from "@/db/schema"
import { eq, and, desc, asc, ilike, or, count } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { createNotification, buildNotificationLink } from "@/lib/notifications"

export async function GET(req: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Accès réservé aux administrateurs" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const page = Math.max(parseInt(searchParams.get("page") ?? "1", 10), 1)
    const pageSize = Math.min(Math.max(parseInt(searchParams.get("pageSize") ?? "20", 10), 1), 100)
    const search = (searchParams.get("search") ?? "").trim()
    const filterStatus = searchParams.get("status") ?? "all"

    const now = new Date()

    // Construire les conditions de filtrage
    const conditions = []

    if (search) {
      conditions.push(
        or(
          ilike(user.name, `%${search}%`),
          ilike(user.email, `%${search}%`)
        )
      )
    }

    if (filterStatus === "active") {
      conditions.push(
        and(
          eq(vendorPromoAccess.status, "active")
        )
      )
    } else if (filterStatus === "revoked") {
      conditions.push(eq(vendorPromoAccess.status, "revoked"))
    } else if (filterStatus === "expired") {
      conditions.push(eq(vendorPromoAccess.status, "expired"))
    }
    // "suspended" n'est pas un statut BD natif : on le gère comme un statut active
    // dont la période est dépassée ou volontairement marquée suspendue côté UI.
    // Aucun filtre spécifique requis au niveau BD pour "suspended" (géré par isExpired).

    // Total (avec filtres)
    const [totalResult] = await db
      .select({ value: count() })
      .from(vendorPromoAccess)
      .innerJoin(user, eq(vendorPromoAccess.vendorId, user.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)

    const total = Number(totalResult?.value ?? 0)

    // Récupération paginée
    const promoAccess = await db
      .select({
        id: vendorPromoAccess.id,
        vendorId: vendorPromoAccess.vendorId,
        vendorName: user.name,
        vendorEmail: user.email,
        grantedBy: vendorPromoAccess.grantedBy,
        revokedBy: vendorPromoAccess.revokedBy,
        status: vendorPromoAccess.status,
        periodStart: vendorPromoAccess.periodStart,
        periodEnd: vendorPromoAccess.periodEnd,
        durationDays: vendorPromoAccess.durationDays,
        reason: vendorPromoAccess.reason,
        createdAt: vendorPromoAccess.createdAt,
        updatedAt: vendorPromoAccess.updatedAt,
        revokedAt: vendorPromoAccess.revokedAt,
      })
      .from(vendorPromoAccess)
      .innerJoin(user, eq(vendorPromoAccess.vendorId, user.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(vendorPromoAccess.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    // Récupérer tous les admins concernés (grantedBy + revokedBy)
    const adminIds = new Set<string>()
    promoAccess.forEach((p) => {
      if (p.grantedBy) adminIds.add(p.grantedBy)
      if (p.revokedBy) adminIds.add(p.revokedBy)
    })

    const adminMap = new Map<string, { id: string; name: string; email: string }>()
    if (adminIds.size > 0) {
      const admins = await db
        .select({ id: user.id, name: user.name, email: user.email })
        .from(user)
        .where(or(...Array.from(adminIds).map((id) => eq(user.id, id))))
      admins.forEach((a) => adminMap.set(a.id, { id: a.id, name: a.name, email: a.email }))
    }

    const enriched = promoAccess.map((p) => {
      const periodEnd = p.periodEnd ? new Date(p.periodEnd) : null
      const isExpired = periodEnd !== null && periodEnd <= now
      const daysRemaining = periodEnd
        ? Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : null

      // Le statut effectif affiché : "suspended" est traité comme "active" mais expiré/suspendu
      const effectiveStatus =
        p.status === "active" && isExpired ? "expired" : p.status

      return {
        ...p,
        grantedByAdmin: p.grantedBy ? adminMap.get(p.grantedBy) ?? null : null,
        revokedByAdmin: p.revokedBy ? adminMap.get(p.revokedBy) ?? null : null,
        isExpired,
        daysRemaining: daysRemaining ?? null,
        effectiveStatus,
      }
    })

    return NextResponse.json({
      promoAccess: enriched,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    })
  } catch (err) {
    console.error("[admin/vendors/promo-access] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Accès réservé aux administrateurs" }, { status: 403 })
    }

    const body = await req.json()
    const { vendorId, durationDays = 30, periodStart, reason } = body

    if (!vendorId) {
      return NextResponse.json({ error: "ID vendeur requis" }, { status: 400 })
    }

    // Vérifier que le vendeur existe et est bien un vendeur
    const [vendor] = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(eq(user.id, vendorId))
      .limit(1)

    if (!vendor) {
      return NextResponse.json({ error: "Vendeur introuvable" }, { status: 404 })
    }
    if (vendor.role !== "vendor") {
      return NextResponse.json({ error: "L'utilisateur n'est pas un vendeur" }, { status: 400 })
    }

    // Vérifier qu'il n'y a pas déjà un accès promotionnel actif ET non expiré
    const [existing] = await db
      .select()
      .from(vendorPromoAccess)
      .where(
        and(
          eq(vendorPromoAccess.vendorId, vendorId),
          eq(vendorPromoAccess.status, "active")
        )
      )
      .limit(1)

    if (existing) {
      const periodEnd = existing.periodEnd ? new Date(existing.periodEnd) : null
      if (periodEnd && periodEnd > new Date()) {
        return NextResponse.json(
          { error: "Ce vendeur a déjà un accès promotionnel actif" },
          { status: 409 }
        )
      }
      // L'existant est expiré : on peut en créer un nouveau
    }

    const startDate = periodStart ? new Date(periodStart) : new Date()
    const endDate = new Date(startDate.getTime() + durationDays * 24 * 60 * 60 * 1000)
    const now = new Date()

    const [newPromo] = await db
      .insert(vendorPromoAccess)
      .values({
        id: crypto.randomUUID(),
        vendorId,
        grantedBy: currentUser.id,
        status: "active",
        periodStart: startDate,
        periodEnd: endDate,
        durationDays,
        reason: reason ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .returning()

    // Notifier le vendeur
    try {
      await createNotification({
        userId: vendorId,
        type: "system",
        title: "Accès promotionnel accordé",
        message: `L'administration vous a accordé un accès promotionnel de ${durationDays} jour${durationDays > 1 ? "s" : ""} à l'espace vendeur.`,
        link: buildNotificationLink("admin", vendorId, "profil"),
      })
    } catch {
      // Ignorer les erreurs de notification
    }

    return NextResponse.json({ promoAccess: newPromo }, { status: 201 })
  } catch (err) {
    console.error("[admin/vendors/promo-access POST] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Accès réservé aux administrateurs" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const action = searchParams.get("action") || "update"

    const body = await req.json()
    const { id, durationDays, periodStart, reason, status } = body

    if (!id) {
      return NextResponse.json({ error: "ID accès requis" }, { status: 400 })
    }

    // Vérifier que l'accès promotionnel existe
    const [promoAccess] = await db
      .select()
      .from(vendorPromoAccess)
      .where(eq(vendorPromoAccess.id, id))
      .limit(1)

    if (!promoAccess) {
      return NextResponse.json({ error: "Accès promotionnel introuvable" }, { status: 404 })
    }

    const now = new Date()
    const updateData: Record<string, unknown> = {
      updatedAt: now,
    }

    if (action === "suspend") {
      updateData.status = "suspended"
    } else if (action === "reactivate") {
      // Réactiver : créer une nouvelle période depuis maintenant (ou date fournie) avec la durée spécifiée
      const startDate = periodStart ? new Date(periodStart) : now
      const days = durationDays && durationDays > 0 ? durationDays : 30
      const newEndDate = new Date(startDate.getTime() + days * 24 * 60 * 60 * 1000)
      updateData.status = "active"
      updateData.periodStart = startDate
      updateData.periodEnd = newEndDate
      updateData.durationDays = days
      // Conserver l'historique : ne pas effacer revokedAt/revokedBy, ils restent pour la traçabilité
    } else if (action === "revoke") {
      updateData.status = "revoked"
      updateData.revokedAt = now
      updateData.revokedBy = currentUser.id
    } else if (status) {
      // Changement direct de statut
      updateData.status = status
      if (status === "revoked") {
        updateData.revokedAt = now
        updateData.revokedBy = currentUser.id
      } else {
        updateData.revokedAt = null
        updateData.revokedBy = null
      }
    } else if (action === "extend" && durationDays) {
      const newEndDate = new Date(promoAccess.periodEnd!.getTime() + durationDays * 24 * 60 * 60 * 1000)
      updateData.periodEnd = newEndDate
      updateData.durationDays = durationDays
      if (promoAccess.status !== "active") {
        updateData.status = "active"
      }
    } else {
      // Mise à jour classique (durée, date de début, raison)
      if (durationDays) {
        const newEndDate = new Date(promoAccess.periodEnd!.getTime() + durationDays * 24 * 60 * 60 * 1000)
        updateData.periodEnd = newEndDate
        updateData.durationDays = durationDays
      }
      if (periodStart) {
        updateData.periodStart = new Date(periodStart)
      }
      if (reason !== undefined) {
        updateData.reason = reason
      }
    }

    const [updated] = await db
      .update(vendorPromoAccess)
      .set(updateData)
      .where(eq(vendorPromoAccess.id, id))
      .returning()

    // Notifier le vendeur selon l'action
    try {
      let title = ""
      let message = ""
      if (action === "suspend" || (status === "suspended")) {
        title = "Accès promotionnel suspendu"
        message = "Votre accès promotionnel a été suspendu par l'administration."
      } else if (action === "reactivate" || (status === "active" && promoAccess.status !== "active")) {
        title = "Accès promotionnel réactivé"
        message = "Votre accès promotionnel a été réactivé par l'administration."
      } else if (action === "revoke" || status === "revoked") {
        title = "Accès promotionnel révoqué"
        message = "Votre accès promotionnel a été révoqué par l'administration."
      } else if (action === "extend") {
        title = "Accès promotionnel prolongé"
        message = `Votre accès promotionnel a été prolongé de ${durationDays} jour${durationDays > 1 ? "s" : ""}.`
      } else if (status) {
        title = "Accès promotionnel mis à jour"
        message = `Le statut de votre accès promotionnel a été modifié : ${status}.`
      }
      if (title) {
        await createNotification({
          userId: promoAccess.vendorId,
          type: "system",
          title,
          message,
          link: buildNotificationLink("admin", promoAccess.vendorId, "profil"),
        })
      }
    } catch {
      // Ignorer les erreurs de notification
    }

    return NextResponse.json({ promoAccess: updated }, { status: 200 })
  } catch (err) {
    console.error("[admin/vendors/promo-access PATCH] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
