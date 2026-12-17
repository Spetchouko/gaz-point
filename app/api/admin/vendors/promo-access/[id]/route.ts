import { NextResponse } from "next/server"
import { db } from "@/db"
import { vendorPromoAccess } from "@/db/schema"
import { eq } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { createNotification, buildNotificationLink } from "@/lib/notifications"

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifie" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Acces reserve aux administrateurs" }, { status: 403 })
    }

    const { id } = await params
    const url = new URL(req.url)
    const body = await req.json().catch(() => ({} as Record<string, unknown>))
    const action = (body?.action as string | undefined) ?? url.searchParams.get("action") ?? undefined
    const durationDays =
      typeof body?.durationDays === "number"
        ? body.durationDays
        : url.searchParams.get("durationDays")
          ? Number(url.searchParams.get("durationDays"))
          : undefined
    const periodStartRaw = body?.periodStart ? new Date(String(body.periodStart)) : undefined
    const periodStart = periodStartRaw && !Number.isNaN(periodStartRaw.getTime()) ? periodStartRaw : undefined
    const reason = typeof body?.reason === "string" ? body.reason : undefined

    const [promo] = await db
      .select()
      .from(vendorPromoAccess)
      .where(eq(vendorPromoAccess.id, id))
      .limit(1)

    if (!promo) {
      return NextResponse.json({ error: "Acces promotionnel introuvable" }, { status: 404 })
    }

    const now = new Date()
    const updateData: Record<string, unknown> = {
      updatedAt: now,
    }

    if (action === "revoke") {
      if (promo.status !== "active") {
        return NextResponse.json({ error: "Cet acces n'est pas actif" }, { status: 400 })
      }
      updateData.status = "revoked"
      updateData.revokedBy = currentUser.id
      updateData.revokedAt = now
    } else if (action === "reactivate") {
      const startDate = periodStart ?? now
      const days = durationDays && durationDays > 0 ? durationDays : 30
      const newEndDate = new Date(startDate.getTime() + days * 24 * 60 * 60 * 1000)
      updateData.status = "active"
      updateData.periodStart = startDate
      updateData.periodEnd = newEndDate
      updateData.durationDays = days
      if (reason !== undefined) updateData.reason = reason
      // keep revokedAt/revokedBy for history
    } else if (action === "extend") {
      const days = durationDays && durationDays > 0 ? durationDays : 30
      const baseEnd = promo.periodEnd ? new Date(promo.periodEnd) : now
      const startBase = baseEnd > now ? baseEnd : now
      const newEndDate = new Date(startBase.getTime() + days * 24 * 60 * 60 * 1000)
      updateData.periodEnd = newEndDate
      updateData.durationDays = (promo.durationDays ?? 0) + days
      if (promo.status !== "active") {
        updateData.status = "active"
        if (!promo.periodStart || new Date(promo.periodStart) > now) {
          updateData.periodStart = now
        }
      }
      if (reason !== undefined) updateData.reason = reason
    } else if (action === "suspend") {
      updateData.status = "suspended"
    } else {
      return NextResponse.json({ error: "Action non supportee" }, { status: 400 })
    }

    const [updated] = await db
      .update(vendorPromoAccess)
      .set(updateData)
      .where(eq(vendorPromoAccess.id, id))
      .returning()

    // Notify vendor (best effort)
    try {
      let title = ""
      let message = ""
      if (action === "revoke") {
        title = "Acces promotionnel revoque"
        message = "Votre acces promotionnel a ete revoque par l'administration."
      } else if (action === "reactivate") {
        title = "Acces promotionnel reactive"
        message = "Votre acces promotionnel a ete reactive par l'administration. Vous beneficiez a nouveau d'un acces complet a votre espace vendeur."
      } else if (action === "extend") {
        title = "Acces promotionnel prolonge"
        message = `Votre acces promotionnel a ete prolonge de ${durationDays ?? 30} jour${(durationDays ?? 30) > 1 ? "s" : ""}.`
      } else if (action === "suspend") {
        title = "Acces promotionnel suspendu"
        message = "Votre acces promotionnel a ete suspendu par l'administration."
      }
      if (title) {
        await createNotification({
          userId: promo.vendorId,
          type: "system",
          title,
          message,
          link: buildNotificationLink("system", promo.vendorId, "profil"),
        })
      }
    } catch {
      // ignore notification errors
    }

    return NextResponse.json({ promoAccess: updated })
  } catch (err) {
    console.error("[admin/vendors/promo-access PATCH] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

/**
 * DELETE /api/admin/vendors/promo-access/[id]
 * Supprime definitivement un acces promotionnel (quel que soit son statut).
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifie" }, { status: 401 })
    }
    const { role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Acces reserve aux administrateurs" }, { status: 403 })
    }

    const { id } = await params

    const [promo] = await db
      .select()
      .from(vendorPromoAccess)
      .where(eq(vendorPromoAccess.id, id))
      .limit(1)

    if (!promo) {
      return NextResponse.json({ error: "Acces promotionnel introuvable" }, { status: 404 })
    }

    await db
      .delete(vendorPromoAccess)
      .where(eq(vendorPromoAccess.id, id))

    return NextResponse.json({
      ok: true,
      message: "Acces promotionnel supprime definitivement",
    })
  } catch (err) {
    console.error("[admin/vendors/promo-access DELETE] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
