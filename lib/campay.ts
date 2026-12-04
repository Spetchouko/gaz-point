import { createHmac, timingSafeEqual } from "node:crypto"
import { validatePaymentCheckoutUrl } from "./payment-checkout"

/**
 * Client API CamPay (fournisseur officiel des paiements Mobile Money
 * GazPoints — MTN MoMo / Orange Money).
 *
 * Références : documentation officielle CamPay
 * (https://documenter.getpostman.com/view/2391374/T1LV8PVA) et SDK Python
 * officiel (https://github.com/CamPay/campay-python-sdk).
 *
 * RÈGLES :
 * - Les identifiants proviennent EXCLUSIVEMENT des variables d'environnement
 *   serveur. Aucun identifiant n'est accepté côté client ni journalisé.
 * - L'environnement (DEMO / LIVE) est choisi uniquement par variable
 *   d'environnement : chaque environnement a son propre endpoint et ses
 *   propres clés. Aucun mélange n'est possible.
 */

/** Environnement CamPay actif. */
export type CampayEnvironment = "demo" | "live"

export interface CampayConfig {
  username: string
  password: string
  environment: CampayEnvironment
}

export interface CampayTokenResponse {
  token: string
  expires_in: number
  token_type?: string
}

/** Corps de la requête `POST /api/get_payment_link/` (page de paiement CamPay). */
export interface CampayPaymentLinkRequest {
  amount: string
  currency: string
  description: string
  external_reference: string
  /**
   * URL de retour en cas de succès. Optionnelle côté API CamPay — obligatoire
   * en production, omise en dev local (le WAF refuse les URLs loopback).
   */
  redirect_url?: string
  /** URL de retour en cas d'échec (même règle que `redirect_url`). */
  failure_redirect_url?: string
  from?: string
  first_name?: string
  last_name?: string
  email?: string
  payment_options?: string
}

/** Réponse de `POST /api/get_payment_link/`. */
export interface CampayPaymentLinkResponse {
  /** URL de la page de paiement sécurisée CamPay (redirection client). */
  link: string
  /** Référence CamPay (UUID4) de la transaction, utilisable pour la vérification. */
  reference: string
}

/** Réponse de `GET /api/transaction/{reference}/`. */
export interface CampayTransactionStatus {
  reference: string
  status: "PENDING" | "SUCCESSFUL" | "FAILED" | string
  amount: string
  currency: string
  operator?: string | null
  code?: string | null
  operator_reference?: string | null
  /** "collect" pour un encaissement, "withdraw" pour un retrait. */
  endpoint?: string | null
  /** Référence interne transmise à la création (`external_reference`). */
  external_reference?: string | null
  phone_number?: string | null
  description?: string | null
  reason?: string | null
  app_amount?: string | null
  redirect_url?: string | null
  failure_redirect_url?: string | null
}

/** Aliases acceptés pour `CAMPAY_ENVIRONMENT` / `CAMPAY_ENV`. */
const ENVIRONMENT_ALIASES: Record<string, CampayEnvironment> = {
  DEMO: "demo",
  DEV: "demo",
  SANDBOX: "demo",
  TEST: "demo",
  LIVE: "live",
  PROD: "live",
  PRODUCTION: "live",
}

/**
 * Résout l'environnement CamPay actif.
 *
 * Priorité : `CAMPAY_ENVIRONMENT` puis `CAMPAY_ENV` (compatibilité),
 * valeur par défaut DEMO. Une valeur inconnue retombe sur DEMO (jamais sur
 * LIVE) pour éviter tout mélange accidentel des environnements.
 */
export function getCampayEnvironment(): CampayEnvironment {
  const raw = (process.env.CAMPAY_ENVIRONMENT ?? process.env.CAMPAY_ENV ?? "DEMO").trim()
  const resolved = ENVIRONMENT_ALIASES[raw.toUpperCase()]
  if (!resolved) {
    console.warn(
      `[campay] Valeur d'environnement inconnue "${raw.slice(0, 32)}" — repli sur DEMO (utilisez DEMO ou LIVE).`
    )
    return "demo"
  }
  return resolved
}

/** Endpoint API officiel de l'environnement donné. */
export function getCampayBaseUrl(environment: CampayEnvironment = getCampayEnvironment()): string {
  return environment === "live" ? "https://www.campay.net" : "https://demo.campay.net"
}

/**
 * Lit une clé de configuration pour l'environnement actif, avec repli sur la
 * variable générique. Ex. `CAMPAY_DEMO_USERNAME` puis `CAMPAY_USERNAME`.
 */
function readCredential(suffix: string, environment: CampayEnvironment): string | undefined {
  const prefix = environment === "live" ? "LIVE" : "DEMO"
  const dedicated = process.env[`CAMPAY_${prefix}_${suffix}`]?.trim()
  if (dedicated) return dedicated
  return process.env[`CAMPAY_${suffix}`]?.trim() || undefined
}

/**
 * Configuration CamPay (serveur uniquement).
 * Lance une erreur explicite si les identifiants sont absents — aucun secret
 * n'est jamais retourné ni journalisé.
 */
export function getCampayConfig(): CampayConfig {
  const environment = getCampayEnvironment()
  const username = readCredential("USERNAME", environment)
  const password = readCredential("PASSWORD", environment)

  if (!username || !password) {
    throw new Error(
      "Identifiants CamPay manquants : renseignez CAMPAY_USERNAME et CAMPAY_PASSWORD (ou CAMPAY_DEMO_USERNAME / CAMPAY_DEMO_PASSWORD) dans les variables d'environnement serveur."
    )
  }

  return { username, password, environment }
}

/**
 * Clé webhook de l'application CamPay (section « Webhook key » du compte
 * CamPay), utilisée pour vérifier la signature JWT (HS256) des callbacks.
 * `null` si absente : la vérification API CamPay reste alors le seul recours.
 */
export function getCampayWebhookKey(): string | null {
  const environment = getCampayEnvironment()
  return readCredential("WEBHOOK_SECRET", environment) ?? null
}

/** Lecture sûre d'un message d'erreur d'API (sans jamais inclure de secret). */
async function readApiError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as Record<string, unknown>
    const detail = body?.detail ?? body?.message ?? body?.error
    if (typeof detail === "string" && detail.trim()) {
      return detail.trim().slice(0, 300)
    }
  } catch {
    // Corps non JSON : on retombe sur le statut HTTP.
  }
  return response.statusText || `HTTP ${response.status}`
}

/** Jeton d'accès CamPay, mis en cache jusqu'à expiration (limite les appels). */
let tokenCache: { environment: CampayEnvironment; value: string; expiresAtMs: number } | null = null

async function getCampayToken(config: CampayConfig): Promise<string> {
  const now = Date.now()
  if (
    tokenCache &&
    tokenCache.environment === config.environment &&
    tokenCache.expiresAtMs > now + 30_000
  ) {
    return tokenCache.value
  }

  const baseUrl = getCampayBaseUrl(config.environment)
  const response = await fetch(`${baseUrl}/api/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Les identifiants ne quittent jamais le serveur et ne sont jamais journalisés.
    body: JSON.stringify({ username: config.username, password: config.password }),
    cache: "no-store",
  })

  if (!response.ok) {
    throw new Error(`CamPay : échec d'obtention du jeton (${response.status}) — ${await readApiError(response)}`)
  }

  const data = (await response.json()) as CampayTokenResponse
  if (!data?.token) {
    throw new Error("CamPay : réponse de jeton invalide")
  }

  const expiresIn = typeof data.expires_in === "number" && data.expires_in > 0 ? data.expires_in : 3600
  tokenCache = {
    environment: config.environment,
    value: data.token,
    expiresAtMs: now + expiresIn * 1000,
  }
  return data.token
}

/**
 * Crée un lien de paiement CamPay : le client est redirigé vers la page de
 * paiement sécurisée hébergée par CamPay (saisie du numéro Mobile Money,
 * validation par PIN opérateur).
 */
export async function createCampayPaymentLink(
  request: CampayPaymentLinkRequest
): Promise<CampayPaymentLinkResponse> {
  const config = getCampayConfig()
  const baseUrl = getCampayBaseUrl(config.environment)
  const token = await getCampayToken(config)

  const response = await fetch(`${baseUrl}/api/get_payment_link/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // La documentation officielle CamPay impose le préfixe « Token ».
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify(request),
    cache: "no-store",
  })

  if (!response.ok) {
    throw new Error(`CamPay : création du paiement impossible (${response.status}) — ${await readApiError(response)}`)
  }

  const data = (await response.json()) as Partial<CampayPaymentLinkResponse>
  if (typeof data?.link !== "string" || typeof data?.reference !== "string") {
    throw new Error("CamPay : réponse de lien de paiement invalide")
  }

  return { link: data.link, reference: data.reference }
}

/**
 * Vérifie l'état d'une transaction auprès de CamPay (source de vérité).
 *
 * Retourne `null` si CamPay ne connaît pas encore la référence (HTTP 404) :
 * cas normal d'un lien de paiement dont le client n'a pas encore initié le
 * paiement (documentation officielle : « if your client does not initiate a
 * payment from the payment link, there will be no result »). Tout autre
 * échec lève une erreur — jamais de confirmation sur une erreur réseau.
 */
export async function getCampayPaymentStatus(
  reference: string
): Promise<CampayTransactionStatus | null> {
  const config = getCampayConfig()
  const baseUrl = getCampayBaseUrl(config.environment)
  const token = await getCampayToken(config)

  const response = await fetch(
    `${baseUrl}/api/transaction/${encodeURIComponent(reference)}/`,
    {
      method: "GET",
      headers: { Authorization: `Token ${token}` },
      cache: "no-store",
    }
  )

  if (response.status === 404) {
    return null
  }
  if (!response.ok) {
    throw new Error(`CamPay : vérification du paiement impossible (${response.status}) — ${await readApiError(response)}`)
  }

  return (await response.json()) as CampayTransactionStatus
}

/**
 * Recherche une transaction par sa référence interne (`external_reference`)
 * dans l'historique CamPay — repli quand la référence du lien de paiement
 * n'est pas encore interrogeable.
 */
export async function findCampayTransactionByExternalReference(
  externalReference: string,
  options?: { days?: number }
): Promise<CampayTransactionStatus | null> {
  const reference = externalReference.trim()
  if (!reference) return null

  const config = getCampayConfig()
  const baseUrl = getCampayBaseUrl(config.environment)
  const token = await getCampayToken(config)

  const days = options?.days && options.days > 0 ? Math.min(options.days, 30) : 7
  const end = new Date()
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000)
  const formatDate = (date: Date) => date.toISOString().slice(0, 10)

  const response = await fetch(`${baseUrl}/api/history/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify({
      start_date: formatDate(start),
      end_date: formatDate(end),
      page: 1,
      items_per_page: 100,
    }),
    cache: "no-store",
  })

  if (!response.ok) {
    throw new Error(`CamPay : historique indisponible (${response.status}) — ${await readApiError(response)}`)
  }

  const data = (await response.json()) as
    | { results?: unknown }
    | Array<Record<string, unknown>>
  const items = Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : []

  for (const item of items) {
    const candidate = item as Partial<CampayTransactionStatus>
    if (
      typeof candidate.external_reference === "string" &&
      candidate.external_reference.trim() === reference
    ) {
      return candidate as CampayTransactionStatus
    }
  }
  return null
}

/** Normalise une chaîne base64/base64url (sans padding ni caractères exotiques). */
function normalizeBase64(value: string): string {
  return value.replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")
}

export interface CampayWebhookVerification {
  valid: boolean
  payload?: Record<string, unknown>
}

/**
 * Vérifie l'authenticité d'un callback CamPay.
 *
 * Chaque callback contient un champ `signature` : un jeton JWT signé avec la
 * clé webhook de l'application CamPay (algorithme HS256). La comparaison est
 * effectuée en temps constant.
 */
export function verifyCampayWebhookSignature(
  signature: string,
  webhookKey?: string
): CampayWebhookVerification {
  const key = webhookKey ?? getCampayWebhookKey()
  if (!key || !signature) {
    return { valid: false }
  }

  try {
    const parts = signature.split(".")
    if (parts.length !== 3) {
      return { valid: false }
    }
    const [headerPart, payloadPart, signaturePart] = parts

    const expected = normalizeBase64(
      createHmac("sha256", key).update(`${headerPart}.${payloadPart}`).digest("base64")
    )
    const actual = normalizeBase64(signaturePart)

    if (actual.length !== expected.length) {
      return { valid: false }
    }
    if (!timingSafeEqual(Buffer.from(actual, "utf8"), Buffer.from(expected, "utf8"))) {
      return { valid: false }
    }

    const header = JSON.parse(Buffer.from(headerPart, "base64url").toString("utf8")) as {
      alg?: string
    }
    if (header?.alg !== "HS256") {
      return { valid: false }
    }

    const payload = JSON.parse(
      Buffer.from(payloadPart, "base64url").toString("utf8")
    ) as Record<string, unknown>

    return { valid: true, payload }
  } catch {
    return { valid: false }
  }
}

/**
 * Valide l'URL de checkout retournée par CamPay avant toute redirection
 * navigateur (HTTPS uniquement, sans identifiants embarqués).
 */
export function sanitizeCheckoutUrl(value: unknown): string {
  return validatePaymentCheckoutUrl(value)
}
