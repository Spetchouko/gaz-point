import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { vendorSubscription, vendorPromoAccess, user } from "@/db/schema"
import { eq, and } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { randomUUID } from "node:crypto"
import { createNotification, buildNotificationLink } from "@/lib/notifications"

type ActivationSource = "payment" | "promotion"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Accès réservé à l'administration" }, { status: 403 })
    }
    const currentUser = staff.user

    const { id: vendorId } = await params
    const body = (await req.json().catch(() => null)) as {
      months?: number
      type?: ActivationSource
      amount?: number
      paymentReference?: string
      durationDays?: number
      reason?: string
    } | null

    const activationSource: ActivationSource = body?.type ?? "payment"
    const months = body?.months ?? 1
    const durationDaysRaw = typeof body?.durationDays === "number" ? body.durationDays : undefined
    if (months < 1 || months > 24) {
      return NextResponse.json({ error: "Durée invalide (1-24 mois)" }, { status: 400 })
    }

    const [vendor] = await db
      .select({ id: user.id, name: user.name, email: user.email, role: user.role })
      .from(user)
      .where(eq(user.id, vendorId))
      .limit(1)

    if (!vendor) {
      return NextResponse.json({ error: "Vendeur introuvable" }, { status: 404 })
    }

    if (vendor.role !== "vendor") {
      return NextResponse.json({ error: "L'utilisateur n'est pas un vendeur" }, { status: 400 })
    }

    if (vendorId === currentUser.id) {
      return NextResponse.json({ error: "Vous ne pouvez pas modifier votre propre abonnement" }, { status: 400 })
    }

    const now = new Date()

    /*──────────────────────────────────────────────
      B. Accorder un accès promotionnel
      → ligne vendor_promo_access, aucun paiement
    ──────────────────────────────────────────────*/
    if (activationSource === "promotion") {
      const durationDays = body?.durationDays ?? 30
      const periodStart = new Date(now)
      const periodEnd = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000)

      // Vérifier qu'il n'y a pas déjà un accès promo actif et non expiré
      const [existingPromo] = await db
        .select()
        .from(vendorPromoAccess)
        .where(
          and(
            eq(vendorPromoAccess.vendorId, vendorId),
            eq(vendorPromoAccess.status, "active")
          )
        )
        .limit(1)

      if (existingPromo) {
        const existingEnd = existingPromo.periodEnd ? new Date(existingPromo.periodEnd) : null
        if (existingEnd && existingEnd > now) {
          return NextResponse.json(
            { error: "Ce vendeur a déjà un accès promotionnel actif" },
            { status: 409 }
          )
        }
      }

      const [newPromo] = await db
        .insert(vendorPromoAccess)
        .values({
          id: randomUUID(),
          vendorId,
          grantedBy: currentUser.id,
          status: "active",
          periodStart,
          periodEnd,
          durationDays,
          reason: body?.reason ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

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

      return NextResponse.json({
        ok: true,
        activationSource: "promotion",
        message: `Accès promotionnel accordé pour ${durationDays} jour${durationDays > 1 ? "s" : ""}`,
        vendor: { id: vendor.id, name: vendor.name },
        promoAccess: newPromo,
      })
    }

    /*──────────────────────────────────────────────
      A. Activer un abonnement payé
      → ligne vendor_subscription avec activation_source = 'payment'
      → nécessite un montant et une référence de paiement réels
    ──────────────────────────────────────────────*/
    const amount = body?.amount ?? 5000
    const paymentReference = body?.paymentReference ?? `ADMIN-PAID-${currentUser.id}-${randomUUID().slice(0, 8)}`

    const [existingSub] = await db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, vendorId))
      .limit(1)

    const paidDurationDays = durationDaysRaw && durationDaysRaw > 0 ? durationDaysRaw : months * 30
    const periodEnd = new Date(now.getTime() + paidDurationDays * 24 * 60 * 60 * 1000)

    if (!existingSub) {
      await db.insert(vendorSubscription).values({
        id: randomUUID(),
        vendorId,
        status: "active",
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        amount,
        currency: "XAF",
        lastPaymentAt: now,
        lastPaymentReference: paymentReference,
        activationSource: "payment",
        createdAt: now,
        updatedAt: now,
      })
    } else {
      const currentEnd = existingSub.currentPeriodEnd ? new Date(existingSub.currentPeriodEnd) : now
      const startFrom = currentEnd > now ? currentEnd : now
      const newEnd = new Date(startFrom.getTime() + paidDurationDays * 24 * 60 * 60 * 1000)

      await db
        .update(vendorSubscription)
        .set({
          status: "active",
          currentPeriodStart: startFrom,
          currentPeriodEnd: newEnd,
          amount,
          currency: "XAF",
          lastPaymentAt: now,
          lastPaymentReference: paymentReference,
          activationSource: "payment",
          updatedAt: now,
        })
        .where(eq(vendorSubscription.vendorId, vendorId))
    }

    return NextResponse.json({
      ok: true,
      activationSource: "payment",
      message: `Abonnement payé activé pour ${paidDurationDays} jour${paidDurationDays > 1 ? "s" : ""}`,
      vendor: { id: vendor.id, name: vendor.name },
    })
  } catch (err) {
    console.error("[admin/vendors/[id]/subscription] error:", err)
    return NextResponse.json({ error: "Erreur lors de l'activation" }, { status: 500 })
  }
}
