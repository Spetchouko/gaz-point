import { NextResponse } from "next/server"
import { db } from "@/db"
import { vendorSubscription, paymentTransaction } from "@/db/schema"
import { eq, desc } from "drizzle-orm"
import { getProUser } from "@/lib/session"

export async function GET() {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    // Fetch current subscription
    const [sub] = await db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, user.id))
      .limit(1)

    // Fetch payment history
    const payments = await db
      .select()
      .from(paymentTransaction)
      .where(eq(paymentTransaction.vendorId, user.id))
      .orderBy(desc(paymentTransaction.initiatedAt))
      .limit(50)

    const now = new Date()
    const periodEnd = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null
    const daysRemaining = periodEnd ? Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null

    const subscriptionStatus = sub?.status ?? "missing"
    let status: "active" | "inactive" | "past_due" | "cancelled" | "missing" = subscriptionStatus as "active" | "inactive" | "past_due" | "cancelled" | "missing"
    if (sub && status === "active" && periodEnd && periodEnd <= now) {
      status = "past_due"
    }

    return NextResponse.json({
      subscription: sub
        ? {
            id: sub.id,
            status,
            currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
            currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
            cancelledAt: sub.cancelledAt?.toISOString() ?? null,
            lastPaymentAt: sub.lastPaymentAt?.toISOString() ?? null,
            lastPaymentReference: sub.lastPaymentReference ?? null,
            amount: sub.amount,
            currency: sub.currency,
            createdAt: sub.createdAt.toISOString(),
            updatedAt: sub.updatedAt.toISOString(),
            daysRemaining,
          }
        : null,
      payments: payments.map((p) => ({
        id: p.id,
        geniuspayReference: p.geniuspayReference,
        geniuspayId: p.geniuspayId,
        amount: p.amount,
        currency: p.currency,
        fees: p.fees,
        netAmount: p.netAmount,
        status: p.status,
        paymentMethod: p.paymentMethod,
        paymentProvider: p.paymentProvider,
        customerName: p.customerName,
        customerEmail: p.customerEmail,
        customerPhone: p.customerPhone,
        initiatedAt: p.initiatedAt.toISOString(),
        completedAt: p.completedAt?.toISOString() ?? null,
        webhookReceivedAt: p.webhookReceivedAt?.toISOString() ?? null,
        webhookVerified: p.webhookVerified,
        environment: p.environment,
      })),
    })
  } catch (err) {
    console.error("[vendor/subscription/history] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}