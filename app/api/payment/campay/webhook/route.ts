import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { paymentTransaction, vendorSubscription } from "@/db/schema"
import { eq } from "drizzle-orm"
import { getCampayPaymentStatus } from "@/lib/campay"

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get("x-camPay-signature") || req.headers.get("x-campay-signature")
    const webhookSecret = process.env.CAMPAY_WEBHOOK_SECRET

    if (webhookSecret && signature) {
      const payload = await req.text()
      const crypto = require("crypto")
      const expectedSignature = crypto
        .createHmac("sha256", webhookSecret)
        .update(payload)
        .digest("hex")

      if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
        console.warn("[campay/webhook] Invalid signature")
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
      }
    }

    const body = await req.json()
    const { event, data } = body as { event: string; data: { reference: string; status: string } }

    if (!event || !data?.reference) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
    }

    const reference = data.reference
    const [transaction] = await db
      .select()
      .from(paymentTransaction)
      .where(eq(paymentTransaction.geniuspayReference, reference))
      .limit(1)

    if (!transaction) {
      console.warn(`[campay/webhook] Transaction not found: ${reference}`)
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 })
    }

    let newStatus: "pending" | "processing" | "completed" | "failed" | "cancelled" | "expired" | "refunded" = "pending"
    let completedAt: Date | null = null

    switch (event) {
      case "payment.successful":
        newStatus = "completed"
        completedAt = new Date()
        break
      case "payment.failed":
        newStatus = "failed"
        break
      case "payment.cancelled":
        newStatus = "cancelled"
        break
      default:
        console.log(`[campay/webhook] Unhandled event: ${event}`)
        return NextResponse.json({ received: true })
    }

    await db
      .update(paymentTransaction)
      .set({
        status: newStatus,
        completedAt,
        webhookReceivedAt: new Date(),
        webhookVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(paymentTransaction.geniuspayReference, reference))

    if (newStatus === "completed") {
      const periodStart = new Date()
      const periodEnd = new Date(periodStart.getTime() + 30 * 24 * 60 * 60 * 1000)

      await db
        .update(vendorSubscription)
        .set({
          status: "active",
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          lastPaymentAt: completedAt,
          lastPaymentReference: reference,
          updatedAt: new Date(),
        })
        .where(eq(vendorSubscription.vendorId, transaction.vendorId))

      console.log(`[campay/webhook] Subscription activated for vendor ${transaction.vendorId}`)
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error("[campay/webhook] error:", err)
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
  }
}