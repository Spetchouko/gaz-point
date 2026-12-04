import { createHmac } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"
import {
  getCampayBaseUrl,
  getCampayEnvironment,
  getCampayWebhookKey,
  verifyCampayWebhookSignature,
} from "@/lib/campay"
import {
  SUBSCRIPTION_TRANSACTION_TYPE,
  VENDOR_SUBSCRIPTION_AMOUNT,
  VENDOR_SUBSCRIPTION_CURRENCY,
  VENDOR_SUBSCRIPTION_DEMO_AMOUNT,
  VENDOR_SUBSCRIPTION_DURATION_DAYS,
  getVendorSubscriptionAmount,
} from "@/lib/vendor-subscription"

let pass = 0
const failures: string[] = []

function expectEq(name: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name} — got ${String(actual)} / want ${String(expected)}`)
  }
}

function readProjectFile(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8")
}

function expectIncludes(name: string, content: string, needle: string) {
  expectEq(name, content.includes(needle), true)
}

function expectNotIncludes(name: string, content: string, needle: string) {
  expectEq(name, content.includes(needle), false)
}

/** Construit un JWT HS256 comme le ferait CamPay (indépendant du code testé). */
function signJwt(payload: Record<string, unknown>, secret: string): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url")
  const header = encode({ alg: "HS256", typ: "JWT" })
  const body = encode(payload)
  const signature = createHmac("sha256", secret)
    .update(`${header}.${body}`)
    .digest("base64url")
  return `${header}.${body}.${signature}`
}

// ---------------------------------------------------------------------------
// Constantes métier
// ---------------------------------------------------------------------------
console.log("\n[1] Constantes d'abonnement")
expectEq("montant 5000 FCFA", VENDOR_SUBSCRIPTION_AMOUNT, 5000)
expectEq("devise XAF", VENDOR_SUBSCRIPTION_CURRENCY, "XAF")
expectEq("durée 30 jours", VENDOR_SUBSCRIPTION_DURATION_DAYS, 30)
expectEq("type de transaction", SUBSCRIPTION_TRANSACTION_TYPE, "vendor_subscription")

// ---------------------------------------------------------------------------
// Montant selon l'environnement (plafond du système DEMO CamPay)
// ---------------------------------------------------------------------------
console.log("\n[1b] Montant selon l'environnement")
expectEq("LIVE facture le montant produit (5000)", getVendorSubscriptionAmount("live"), 5000)
expectEq(
  "DEMO utilise le plafond démo",
  getVendorSubscriptionAmount("demo"),
  VENDOR_SUBSCRIPTION_DEMO_AMOUNT
)
expectEq("plafond démo = 100 XAF (ER201 CamPay)", VENDOR_SUBSCRIPTION_DEMO_AMOUNT, 100)

const savedDemoAmount = process.env.CAMPAY_DEMO_AMOUNT
try {
  process.env.CAMPAY_DEMO_AMOUNT = "50"
  expectEq("surcharge DEMO autorisée (50)", getVendorSubscriptionAmount("demo"), 50)
  expectEq("surcharge sans effet sur LIVE", getVendorSubscriptionAmount("live"), 5000)
  process.env.CAMPAY_DEMO_AMOUNT = "5000"
  expectEq("surcharge > plafond démo → repli 100", getVendorSubscriptionAmount("demo"), 100)
  process.env.CAMPAY_DEMO_AMOUNT = "abc"
  expectEq("surcharge invalide → repli 100", getVendorSubscriptionAmount("demo"), 100)
  delete process.env.CAMPAY_DEMO_AMOUNT
  expectEq("pas de surcharge → 100", getVendorSubscriptionAmount("demo"), 100)
} finally {
  if (savedDemoAmount === undefined) delete process.env.CAMPAY_DEMO_AMOUNT
  else process.env.CAMPAY_DEMO_AMOUNT = savedDemoAmount
}

// ---------------------------------------------------------------------------
// Bascule DEMO / LIVE via variables d'environnement uniquement
// ---------------------------------------------------------------------------
console.log("\n[2] Environnement DEMO / LIVE (variable d'environnement uniquement)")
const originalEnv = { ...process.env }

function withEnv<T>(overrides: Record<string, string | undefined>, fn: () => T): T {
  for (const key of ["CAMPAY_ENVIRONMENT", "CAMPAY_ENV", "CAMPAY_WEBHOOK_SECRET"]) {
    delete process.env[key]
  }
  Object.assign(process.env, overrides)
  try {
    return fn()
  } finally {
    for (const key of ["CAMPAY_ENVIRONMENT", "CAMPAY_ENV", "CAMPAY_WEBHOOK_SECRET"]) {
      delete process.env[key]
    }
    Object.assign(process.env, originalEnv)
  }
}

expectEq(
  "défaut DEMO si absent",
  withEnv({}, () => getCampayEnvironment()),
  "demo"
)
expectEq(
  "CAMPAY_ENVIRONMENT=DEMO",
  withEnv({ CAMPAY_ENVIRONMENT: "DEMO" }, () => getCampayEnvironment()),
  "demo"
)
expectEq(
  "CAMPAY_ENVIRONMENT=LIVE",
  withEnv({ CAMPAY_ENVIRONMENT: "LIVE" }, () => getCampayEnvironment()),
  "live"
)
expectEq(
  "repli CAMPAY_ENV (compatibilité)",
  withEnv({ CAMPAY_ENV: "live" }, () => getCampayEnvironment()),
  "live"
)
expectEq(
  "valeur inconnue → repli DEMO (jamais LIVE)",
  withEnv({ CAMPAY_ENVIRONMENT: "PRODUCTION_MODE" }, () => getCampayEnvironment()),
  "demo"
)
expectEq(
  "endpoint DEMO = demo.campay.net",
  withEnv({ CAMPAY_ENVIRONMENT: "DEMO" }, () => getCampayBaseUrl()),
  "https://demo.campay.net"
)
expectEq(
  "endpoint LIVE = www.campay.net",
  withEnv({ CAMPAY_ENVIRONMENT: "LIVE" }, () => getCampayBaseUrl()),
  "https://www.campay.net"
)
expectEq(
  "pas de mélange : l'endpoint dépend de l'environnement",
  withEnv({ CAMPAY_ENVIRONMENT: "DEMO" }, () => getCampayBaseUrl()) !==
    withEnv({ CAMPAY_ENVIRONMENT: "LIVE" }, () => getCampayBaseUrl()),
  true
)
expectEq(
  "CAMPAY_ENVIRONMENT prime sur CAMPAY_ENV",
  withEnv(
    { CAMPAY_ENVIRONMENT: "DEMO", CAMPAY_ENV: "LIVE" },
    () => getCampayEnvironment()
  ),
  "demo"
)

// ---------------------------------------------------------------------------
// Signature webhook (JWT HS256)
// ---------------------------------------------------------------------------
console.log("\n[3] Signature webhook CamPay (JWT HS256)")
const webhookKey = "test-webhook-key-123"
const validSignature = signJwt(
  { status: "SUCCESSFUL", reference: "abc", amount: "5000", currency: "XAF" },
  webhookKey
)

expectEq(
  "signature valide acceptée",
  verifyCampayWebhookSignature(validSignature, webhookKey).valid,
  true
)
expectEq(
  "payload décodé présent",
  typeof verifyCampayWebhookSignature(validSignature, webhookKey).payload,
  "object"
)
expectEq(
  "mauvaise clé rejetée",
  verifyCampayWebhookSignature(validSignature, "autre-cle").valid,
  false
)
expectEq(
  "signature vide rejetée",
  verifyCampayWebhookSignature("", webhookKey).valid,
  false
)
expectEq(
  "signature malformée rejetée (pas de crash)",
  verifyCampayWebhookSignature("pas-un-jwt", webhookKey).valid,
  false
)
expectEq(
  "tampon de signature falsifié rejeté",
  verifyCampayWebhookSignature(validSignature.slice(0, -4) + "AAAA", webhookKey).valid,
  false
)
expectEq(
  "payload falsifié rejeté",
  verifyCampayWebhookSignature(
    validSignature.replace(/\.[^.]+$/, ".AAAA"), // conserve le format, change la valeur
    webhookKey
  ).valid,
  false
)
expectEq(
  "alg ≠ HS256 rejetée",
  verifyCampayWebhookSignature(
    (() => {
      const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url")
      const header = encode({ alg: "none", typ: "JWT" })
      const body = encode({ status: "SUCCESSFUL" })
      const sig = createHmac("sha256", webhookKey).update(`${header}.${body}`).digest("base64url")
      return `${header}.${body}.${sig}`
    })(),
    webhookKey
  ).valid,
  false
)
expectEq(
  "sans clé configurée → toujours invalide",
  withEnv({}, () => verifyCampayWebhookSignature(validSignature).valid),
  false
)
expectEq(
  "clé webhook absente (null) sans crash",
  withEnv({}, () => getCampayWebhookKey()),
  null
)

// ---------------------------------------------------------------------------
// Règles de sécurité dans le code (audit statique)
// ---------------------------------------------------------------------------
console.log("\n[4] Règles de sécurité (code source)")

const initiateRoute = readProjectFile("app/api/vendor/subscription/initiate/route.ts")
expectNotIncludes(
  "initiate : aucun identifiant CamPay accepté du client",
  initiateRoute,
  "campayUsername"
)
expectNotIncludes(
  "initiate : aucun mot de passe accepté du client",
  initiateRoute,
  "campayPassword"
)
expectIncludes(
  "initiate : transaction créée côté serveur",
  initiateRoute,
  "paymentTransaction"
)
expectIncludes(
  "initiate : référence interne unique",
  initiateRoute,
  "randomUUID()"
)
expectIncludes(
  "initiate : anti-doublon (réutilisation d'un paiement en attente)",
  initiateRoute,
  "PENDING_TRANSACTION_REUSE_MS"
)
expectIncludes(
  "initiate : aucune période créditée avant paiement",
  initiateRoute,
  'status: "inactive"'
)
expectIncludes(
  "initiate : montant selon l'environnement (plafond démo respecté)",
  initiateRoute,
  "getVendorSubscriptionAmount"
)

const webhookRoute = readProjectFile("app/api/payment/campay/webhook/route.ts")
expectIncludes(
  "webhook : vérification de signature obligatoire si clé présente",
  webhookRoute,
  "verifyCampayWebhookSignature"
)
expectIncludes(
  "webhook : rejet si signature absente",
  webhookRoute,
  "Signature absente"
)
expectIncludes(
  "webhook : re-vérification via l'API CamPay (jamais le payload seul)",
  webhookRoute,
  "reconcileVendorSubscriptionPayment"
)
expectIncludes(
  "webhook : méthode GET prise en charge",
  webhookRoute,
  "export async function GET"
)
expectIncludes(
  "webhook : méthode POST prise en charge",
  webhookRoute,
  "export async function POST"
)

const lib = readProjectFile("lib/vendor-subscription.ts")
expectIncludes(
  "reconcile : contrôle du montant face à l'API CamPay",
  lib,
  "Math.round(amount) === transaction.amount"
)
expectIncludes(
  "reconcile : contrôle de la devise",
  lib,
  "currency === transaction.currency.trim().toUpperCase()"
)
expectIncludes(
  "reconcile : contrôle de l'environnement (pas de croisement DEMO/LIVE)",
  lib,
  "transactionEnvironment !== currentEnvironment"
)
expectIncludes(
  "reconcile : rejet des retraits (withdraw)",
  lib,
  'endpoint !== "withdraw"'
)
expectIncludes(
  "activation : garde anti double-crédit",
  lib,
  "lastPaymentReference === internalReference"
)
expectIncludes(
  "activation : transition atomique anti-double-activation",
  lib,
  "ne(paymentTransaction.status, \"completed\")"
)

const successPage = readProjectFile("app/paiement/succes/page.tsx")
expectIncludes(
  "retour succès : vérification serveur (pas de validation navigateur)",
  successPage,
  "/api/vendor/subscription/verify"
)
expectIncludes(
  "retour succès : état pending distinct",
  successPage,
  '"pending"'
)
expectIncludes(
  "retour succès : état failed distinct",
  successPage,
  '"failed"'
)

const failurePage = readProjectFile("app/paiement/echec/page.tsx")
expectIncludes(
  "retour échec : re-vérification serveur (le redirect ne prouve rien)",
  failurePage,
  "/api/vendor/subscription/verify"
)

const abonnementPage = readProjectFile("app/dashboard/vendeur/abonnement/page.tsx")
expectNotIncludes(
  "page abonnement : plus de collecte de mot de passe CamPay",
  abonnementPage,
  "campayPassword"
)
expectNotIncludes(
  "page abonnement : plus de modal de saisie d'identifiants",
  abonnementPage,
  "PaymentModal"
)

// Les identifiants ne doivent jamais être exposés au navigateur.
const campayLib = readProjectFile("lib/campay.ts")
expectIncludes(
  "lib campay : lecture des identifiants depuis process.env",
  campayLib,
  "process.env"
)
expectNotIncludes(
  "lib campay : aucun endpoint de production erroné (api.campay.net)",
  campayLib,
  "https://api.campay.net"
)
expectIncludes(
  "lib campay : endpoint DEMO officiel",
  campayLib,
  "https://demo.campay.net"
)
expectIncludes(
  "lib campay : endpoint LIVE officiel",
  campayLib,
  "https://www.campay.net"
)
expectIncludes(
  "lib campay : authentification « Token » (officiel)",
  campayLib,
  "Authorization: `Token ${token}`"
)

// ---------------------------------------------------------------------------
// Bilan
// ---------------------------------------------------------------------------
if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
