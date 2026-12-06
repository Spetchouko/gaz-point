import { NextResponse } from "next/server"
import { db } from "@/db"
import { paymentTransaction, vendorSubscription } from "@/db/schema"
import { and, desc, eq, gt } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { randomUUID } from "node:crypto"
import { getCampayEnvironment } from "@/lib/campay"
import {
  PENDING_TRANSACTION_REUSE_MS,
  SUBSCRIPTION_TRANSACTION_TYPE,
  VENDOR_SUBSCRIPTION_CURRENCY,
  getVendorSubscriptionAmount,
  initiateVendorSubscriptionPayment,
} from "@/lib/vendor-subscription"

export const dynamic = "force-dynamic"

/**
 * POST /api/vendor/subscription/collect
 *
 * Initie une collecte directe Mobile Money (MTN MoMo / Orange Money).
 *
 * - Le vendeur fournit son numéro de téléphone et choisit son opérateur.
 * - CamPay envoie la demande de paiement sur le téléphone (USSD/Push).
 * - Pas de redirection externe : le vendeur reste sur GazPoints.
 * - Le frontend fait du polling sur /api/vendor/subscription/poll pour le statut.
 */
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

    const body = (await req.json().catch(() => null)) as {
      phoneNumber: string
      operator: "MTN" | "ORANGE"
    } | null

    if (!body || !body.phoneNumber || !body.operator) {
      return NextResponse.json(
        { error: "Numéro de téléphone et opérateur requis" },
        { status: 400 }
      )
    }

    // Valider le format du numéro (Cameroun: +237 ou 6/2/3xxxxxxxx)
    const cleanPhone = body.phoneNumber.replace(/\s+/g, "").replace(/^\+237/, "").replace(/^0/, "")
    if (!/^[236]\d{8}$/.test(cleanPhone)) {
      return NextResponse.json(
        { error: "Format de numéro invalide (ex: 6xx xxx xxx ou +237 6xx xxx xxx)" },
        { status: 400 }
      )
    }

    const now = new Date()
    const environment = getCampayEnvironment()
    const amount = getVendorSubscriptionAmount(environment)

    // Ligne d'abonnement : créée si absente
    const [existingSub] = await db
      .select()
      .from(vendorSubscription)
      .where(eq(vendorSubscription.vendorId, currentUser.id))
      .limit(1)

    if (!existingSub) {
      await db
        .insert(vendorSubscription)
        .values({
          id: randomUUID(),
          vendorId: currentUser.id,
          status: "inactive",
          amount,
          currency: VENDOR_SUBSCRIPTION_CURRENCY,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
    }

    // Anti-doublon : réutiliser une transaction pending récente du même environnement
    const [recentPending] = await db
      .select()
      .from(paymentTransaction)
      .where(
        and(
          eq(paymentTransaction.vendorId, currentUser.id),
          eq(paymentTransaction.status, "pending"),
          eq(paymentTransaction.environment, environment),
          gt(paymentTransaction.initiatedAt, new Date(now.getTime() - PENDING_TRANSACTION_REUSE_MS))
        )
      )
      .orderBy(desc(paymentTransaction.initiatedAt))
      .limit(1)

    if (recentPending?.geniuspayReference) {
      return NextResponse.json({
        reference: recentPending.geniuspayReference,
        checkoutUrl: recentPending.checkoutUrl,
        reused: true,
      })
    }

    // Référence interne unique
    const reference = randomUUID()
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "")
    const successUrl = `${siteUrl}/paiement/succes?ref=${reference}`
    const failureUrl = `${siteUrl}/paiement/echec?ref=${reference}`

    const nameParts = currentUser.name.trim().split(/\s+/)
    const firstName = nameParts[0]
    const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined

    let collect: { reference: string; campayReference: string; status: string; checkoutUrl?: string | null }
    let usedDirectCollect = false

    // En DEMO : utiliser le payment link (la collecte directe n'est pas dispo en DEMO)
    // En LIVE : essayer la collecte directe, fallback sur payment link si échec
    if (environment === "demo") {
      const payment = await initiateVendorSubscriptionPayment({
        vendorId: currentUser.id,
        vendorEmail: currentUser.email,
        vendorName: currentUser.name,
        vendorPhone: currentUser.phoneNumber ?? null,
      })
      collect = {
        reference,
        campayReference: payment.campayReference,
        status: "pending",
        checkoutUrl: payment.checkoutUrl,
      }
    } else {
      try {
        // LIVE : tenter la collecte directe
        const directCollect = await initiateVendorSubscriptionCollect({
          vendorId: currentUser.id,
          vendorEmail: currentUser.email,
          vendorName: currentUser.name,
          vendorPhone: currentUser.phoneNumber ?? null,
          phoneNumber: `+237${cleanPhone}`,
          operator: body.operator,
        })
        collect = {
          ...directCollect,
          checkoutUrl: null,
        }
        usedDirectCollect = true
      } catch (err) {
        // Fallback sur payment link si collecte directe échoue
        console.warn("[vendor/subscription/collect] Collecte directe échouée, fallback payment link:", err)
        const payment = await initiateVendorSubscriptionPayment({
          vendorId: currentUser.id,
          vendorEmail: currentUser.email,
          vendorName: currentUser.name,
          vendorPhone: currentUser.phoneNumber ?? null,
        })
        collect = {
          reference,
          campayReference: payment.campayReference,
          status: "pending",
          checkoutUrl: payment.checkoutUrl,
        }
        usedDirectCollect = false
      }
    }

    // Enregistrer la transaction
    await db.insert(paymentTransaction).values({
      id: randomUUID(),
      vendorId: currentUser.id,
      geniuspayReference: reference,
      campayReference: collect.campayReference,
      amount,
      currency: VENDOR_SUBSCRIPTION_CURRENCY,
      status: "pending",
      paymentMethod: "mobile_money",
      paymentProvider: "campay",
      customerName: currentUser.name,
      customerEmail: currentUser.email,
      customerPhone: `+237${cleanPhone}`,
      checkoutUrl: collect.checkoutUrl,
      successUrl,
      errorUrl: failureUrl,
      metadata: JSON.stringify({
        internal_reference: reference,
        campay_reference: collect.campayReference,
        vendor_id: currentUser.id,
        type: SUBSCRIPTION_TRANSACTION_TYPE,
        environment: environment,
        operator: body.operator,
        phone_number: `+237${cleanPhone}`,
        used_direct_collect: usedDirectCollect,
      }),
      environment: environment,
      initiatedAt: now,
      createdAt: now,
      updatedAt: now,
    })

    return NextResponse.json({
      reference,
      campayReference: collect.campayReference,
      status: collect.status,
      checkoutUrl: collect.checkoutUrl,
      usedDirectCollect,
    })
  } catch (err) {
    console.error("[vendor/subscription/collect] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de l'initialisation de la collecte"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}