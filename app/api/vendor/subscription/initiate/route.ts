import { NextResponse } from "next/server"
import { db } from "@/db"
import { vendorSubscription, paymentTransaction } from "@/db/schema"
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
 * Initialise un paiement d'abonnement vendeur (5 000 FCFA / 30 jours en LIVE ;
 * plafond de démonstration CamPay en DEMO).
 *
 * - Aucun identifiant CamPay n'est accepté côté client : les identifiants
 *   proviennent exclusivement des variables d'environnement serveur.
 * - La transaction est créée côté serveur avec une référence interne unique
 *   liée au vendeur, puis le client est redirigé vers la page de paiement
 *   sécurisée CamPay. Aucune validation de paiement n'a lieu ici.
 * - Les clics répétés réutilisent un lien de paiement récent en attente
 *   (anti-doublon).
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

    const now = new Date()

    // Environnement CamPay actif + montant correspondant (le système DEMO
    // CamPay plafonne à 100 XAF ; le LIVE facture le montant produit).
    const environment = getCampayEnvironment()
    const amount = getVendorSubscriptionAmount(environment)

    // Ligne d'abonnement : créée si absente, sans période créditée —
    // les dates de début/fin ne sont posées qu'après paiement vérifié.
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

    // Anti-doublon : si un paiement du même environnement est en cours depuis
    // peu, on réutilise son lien de création au lieu de créer une 2e transaction.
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

    if (recentPending?.checkoutUrl) {
      return NextResponse.json({
        checkoutUrl: recentPending.checkoutUrl,
        reference: recentPending.geniuspayReference,
        reused: true,
      })
    }

    // Création du paiement sur CamPay : on obtient l'URL de la page de
    // paiement réelle hébergée par CamPay.
    const payment = await initiateVendorSubscriptionPayment({
      vendorId: currentUser.id,
      vendorEmail: currentUser.email,
      vendorName: currentUser.name,
      vendorPhone: currentUser.phoneNumber ?? null,
    })

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "")

    await db.insert(paymentTransaction).values({
      id: randomUUID(),
      vendorId: currentUser.id,
      geniuspayReference: payment.reference,
      amount,
      currency: VENDOR_SUBSCRIPTION_CURRENCY,
      status: "pending",
      paymentMethod: "mobile_money",
      paymentProvider: "campay",
      customerName: currentUser.name,
      customerEmail: currentUser.email,
      customerPhone: currentUser.phoneNumber,
      checkoutUrl: payment.checkoutUrl,
      successUrl: `${siteUrl}/paiement/succes?ref=${payment.reference}`,
      errorUrl: `${siteUrl}/paiement/echec?ref=${payment.reference}`,
      metadata: JSON.stringify({
        internal_reference: payment.reference,
        campay_reference: payment.campayReference,
        vendor_id: currentUser.id,
        type: SUBSCRIPTION_TRANSACTION_TYPE,
        environment: payment.environment,
      }),
      environment: payment.environment,
      initiatedAt: now,
      createdAt: now,
      updatedAt: now,
    })

    return NextResponse.json({
      checkoutUrl: payment.checkoutUrl,
      reference: payment.reference,
    })
  } catch (err) {
    console.error("[vendor/subscription/initiate] error:", err)
    const message = err instanceof Error ? err.message : "Erreur lors de l'initialisation du paiement"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
