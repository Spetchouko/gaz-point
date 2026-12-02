import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { vendorSubscription, user } from "@/db/schema"
import { eq } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { randomUUID } from "node:crypto"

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
    const body = (await req.json().catch(() => null)) as { months?: number } | null

    const months = body?.months ?? 1
    if (months < 1 || months > 24) {
      return NextResponse.json({ error: "Durée invalide (1-24 mois)" }, { status: 400 })
    }

    const [vendor] = await db
      .select({ id: user.id, name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, vendorId))
      .limit(1)

    if (!vendor) {
      return NextResponse.json({ error: "Vendeur introuvable" }, { status: 404 })
    }

    if (vendorId === currentUser.id) {
      return NextResponse.json({ error: "Vous ne pouvez pas modifier votre propre abonnement" }, { status: 400 })
    }

    const [existingSub] = await db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, vendorId))
      .limit(1)

    const now = new Date()
    const periodEnd = new Date(now.getTime() + months * 30 * 24 * 60 * 60 * 1000)

    if (!existingSub) {
      await db.insert(vendorSubscription).values({
        id: randomUUID(),
        vendorId,
        status: "active",
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        amount: 0,
        currency: "XAF",
        lastPaymentAt: now,
        lastPaymentReference: `ADMIN-GRANT-${currentUser.id}`,
        createdAt: now,
        updatedAt: now,
      })
    } else {
      const currentEnd = existingSub.currentPeriodEnd ? new Date(existingSub.currentPeriodEnd) : now
      const startFrom = currentEnd > now ? currentEnd : now
      const newEnd = new Date(startFrom.getTime() + months * 30 * 24 * 60 * 60 * 1000)

      await db
        .update(vendorSubscription)
        .set({
          status: "active",
          currentPeriodStart: startFrom,
          currentPeriodEnd: newEnd,
          lastPaymentAt: now,
          lastPaymentReference: `ADMIN-GRANT-${currentUser.id}`,
          updatedAt: now,
        })
        .where(eq(vendorSubscription.vendorId, vendorId))
    }

    return NextResponse.json({
      ok: true,
      message: `Abonnement activé pour ${months} mois`,
      vendor: { id: vendor.id, name: vendor.name },
    })
  } catch (err) {
    console.error("[admin/vendors/[id]/subscription] error:", err)
    return NextResponse.json({ error: "Erreur lors de l'activation" }, { status: 500 })
  }
}