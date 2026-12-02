import { NextResponse } from "next/server"
import { db } from "@/db"
import { user, vendorSubscription, paymentTransaction } from "@/db/schema"
import { eq } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { randomUUID } from "node:crypto"
import { initiateVendorSubscriptionPayment } from "@/lib/campay"

export async function POST(req: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    // Parse optional Campay credentials from request body
    let campayUsername: string | undefined
    let campayPassword: string | undefined
    try {
      const body = await req.json()
      campayUsername = body.campayUsername
      campayPassword = body.campayPassword
    } catch {
      // Body is optional, ignore parse errors
    }

    const [existingSub] = await db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, currentUser.id))
      .limit(1)

    const now = new Date()
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)

    if (!existingSub) {
      await db.insert(vendorSubscription).values({
        id: randomUUID(),
        vendorId: currentUser.id,
        status: "inactive",
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        amount: 5000,
        currency: "XAF",
        createdAt: now,
        updatedAt: now,
      })
    } else if (existingSub.status === "cancelled" || existingSub.status === "inactive") {
      await db
        .update(vendorSubscription)
        .set({
          status: "inactive",
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          updatedAt: now,
        })
        .where(eq(vendorSubscription.vendorId, currentUser.id))
    }

    const { checkoutUrl, reference } = await initiateVendorSubscriptionPayment(
      currentUser.id,
      currentUser.email,
      currentUser.name,
      currentUser.phoneNumber ?? null,
      campayUsername,
      campayPassword
    )

    await db.insert(paymentTransaction).values({
      id: randomUUID(),
      vendorId: currentUser.id,
      geniuspayReference: reference,
      amount: 5000,
      currency: "XAF",
      status: "pending",
      paymentMethod: "mobile_money",
      paymentProvider: "campay",
      customerName: currentUser.name,
      customerEmail: currentUser.email,
      customerPhone: currentUser.phoneNumber,
      checkoutUrl,
      successUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/paiement/succes?ref=${reference}`,
      errorUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/paiement/echec?ref=${reference}`,
      metadata: JSON.stringify({ vendor_id: currentUser.id, type: "vendor_subscription" }),
      environment: process.env.CAMPAY_ENV || "demo",
      initiatedAt: now,
      createdAt: now,
      updatedAt: now,
    })

    return NextResponse.json({ checkoutUrl, reference })
  } catch (err) {
    console.error("[vendor/subscription/initiate] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de l'initialisation du paiement"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}