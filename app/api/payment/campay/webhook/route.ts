import { NextRequest, NextResponse } from "next/server"
import { getCampayWebhookKey, verifyCampayWebhookSignature } from "@/lib/campay"
import {
  findPaymentTransaction,
  reconcileVendorSubscriptionPayment,
} from "@/lib/vendor-subscription"

export const dynamic = "force-dynamic"

/**
 * Webhook CamPay (callback de transaction).
 *
 * Accessible publiquement (les callbacks CamPay arrivent sans session), mais :
 * 1. l'authenticité est vérifiée par la signature JWT (HS256) signée avec la
 *    clé webhook de l'application CamPay — rejetée si absente ou invalide ;
 * 2. quelle que soit la signature, la transaction est RE-VÉRIFIÉE auprès de
 *    l'API CamPay (statut, montant, devise, environnement, référence) — c'est
 *    l'API CamPay qui fait foi, jamais le payload seul ;
 * 3. le traitement est idempotent : un callback dupliqué ne confirme ni ne
 *    crédite l'abonnement une seconde fois.
 *
 * CamPay autorise un callback GET ou POST (paramètre de l'application) : les
 * deux méthodes sont implémentées.
 */

type CallbackPayload = Record<string, unknown>

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

async function handleCampayCallback(req: NextRequest): Promise<NextResponse> {
  // 1. Lecture du payload (POST JSON ou query string GET).
  let payload: CallbackPayload
  if (req.method === "POST") {
    const raw = await req.text()
    try {
      payload = JSON.parse(raw) as CallbackPayload
    } catch {
      return NextResponse.json({ error: "Payload JSON invalide" }, { status: 400 })
    }
  } else {
    payload = Object.fromEntries(req.nextUrl.searchParams.entries())
  }

  // 2. Authenticité : signature JWT HS256 de CamPay (champ `signature`).
  const webhookKey = getCampayWebhookKey()
  const signature = asString(payload.signature)

  if (webhookKey) {
    if (!signature) {
      console.warn("[campay/webhook] Callback rejeté : signature absente")
      return NextResponse.json({ error: "Signature absente" }, { status: 401 })
    }
    const verification = verifyCampayWebhookSignature(signature, webhookKey)
    if (!verification.valid) {
      console.warn("[campay/webhook] Callback rejeté : signature invalide")
      return NextResponse.json({ error: "Signature invalide" }, { status: 401 })
    }
  } else {
    // Sans clé webhook, seule la vérification API CamPay protège : on journalise
    // pour que l'administrateur configure la clé webhook.
    console.warn(
      "[campay/webhook] CAMPAY_WEBHOOK_SECRET absent : authenticité reposant uniquement sur la vérification API CamPay"
    )
  }

  // 3. Les retraits (withdraw) ne concernent jamais l'abonnement : ignorés.
  const endpoint = asString(payload.endpoint).toLowerCase()
  if (endpoint === "withdraw") {
    return NextResponse.json({ received: true, ignored: "withdraw" })
  }

  const campayReference = asString(payload.reference)
  const externalReference = asString(payload.external_reference)
  if (!campayReference && !externalReference) {
    return NextResponse.json({ error: "Référence de transaction absente" }, { status: 400 })
  }

  // 4. Localisation de la transaction (référence interne d'abord, sinon
  //    référence CamPay via les métadonnées).
  const transaction = await findPaymentTransaction([externalReference, campayReference])
  if (!transaction) {
    console.warn(
      `[campay/webhook] Transaction inconnue : external_reference=${externalReference || "n/a"} reference=${campayReference || "n/a"}`
    )
    return NextResponse.json({ error: "Transaction introuvable" }, { status: 404 })
  }

  // 4b. Contrôle du montant et de la devise portés par le callback : refusés
  //     s'ils diffèrent de l'enregistrement (le montant DEMO renvoyé par
  //     l'API CamPay vaut 0.00, le callback porte donc la valeur faisant foi).
  //     L'API CamPay est ensuite réinterrogée : jamais d'activation sur le
  //     payload seul.
  const payloadAmount = Number(asString(payload.amount))
  if (
    asString(payload.amount) !== "" &&
    Number.isFinite(payloadAmount) &&
    payloadAmount > 0 &&
    Math.round(payloadAmount) !== transaction.amount
  ) {
    console.warn(
      `[campay/webhook] Montant non concordant pour ${transaction.geniuspayReference} : confirmation refusée`
    )
    return NextResponse.json({ error: "Montant non concordant" }, { status: 400 })
  }
  const payloadCurrency = asString(payload.currency).toUpperCase()
  if (payloadCurrency && payloadCurrency !== transaction.currency.trim().toUpperCase()) {
    console.warn(
      `[campay/webhook] Devise non concordante pour ${transaction.geniuspayReference} : confirmation refusée`
    )
    return NextResponse.json({ error: "Devise non concordante" }, { status: 400 })
  }

  // 5. Vérification AUTHORETIVE CamPay + activation idempotente. La référence
  //    de transaction transmise par CamPay est interrogée en priorité.
  const result = await reconcileVendorSubscriptionPayment(transaction.geniuspayReference, {
    campayReference: campayReference || null,
  })

  switch (result.outcome) {
    case "confirmed":
    case "pending":
    case "failed":
      return NextResponse.json({ received: true, outcome: result.outcome })
    case "not_found":
      return NextResponse.json({ error: "Transaction introuvable" }, { status: 404 })
    case "mismatch":
      console.warn(
        `[campay/webhook] Données non concordantes pour ${transaction.geniuspayReference} : confirmation refusée`
      )
      return NextResponse.json({ error: "Données de paiement non concordantes" }, { status: 400 })
    case "error":
    default:
      // Vérification impossible : on refuse de confirmer (CamPay permet un
      // renvoi manuel depuis le compte, et le retour navigateur vérifiera aussi).
      return NextResponse.json({ error: "Vérification CamPay impossible" }, { status: 502 })
  }
}

export async function POST(req: NextRequest) {
  try {
    return await handleCampayCallback(req)
  } catch (err) {
    console.error("[campay/webhook] error:", err)
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  try {
    return await handleCampayCallback(req)
  } catch (err) {
    console.error("[campay/webhook] error:", err)
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
  }
}
