/**
 * Intégration Google Search Console (lecture seule).
 *
 * Aucune donnée n'est inventée : si les identifiants ne sont pas configurés,
 * l'interface affiche un état vide expliquant comment activer la connexion.
 *
 * Variables d'environnement attendues (jamais exposées au navigateur) :
 *   GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN   jeton OAuth2 avec le scope webmasters.readonly
 *   GOOGLE_SEARCH_CONSOLE_SITE_URL        propriété vérifiée, ex. sc-domain:gazpoints.com
 *   GOOGLE_CLIENT_ID                      (réutilisé si présent)
 *   GOOGLE_CLIENT_SECRET                  (réutilisé si présent)
 *
 * Alternative sans jeton utilisateur :
 *   GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON  JSON complet du compte de service
 *   (le compte doit être invité dans la Search Console)
 */

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
const API_BASE = "https://searchconsole.googleapis.com/webmasters/v3"

type CachedToken = { token: string; expiresAt: number }
let cachedToken: CachedToken | null = null

export type SearchConsoleConfig = {
  configured: boolean
  siteUrl: string | null
  hasRefreshToken: boolean
  hasServiceAccount: boolean
  missing: string[]
}

export function getSearchConsoleConfig(): SearchConsoleConfig {
  const refreshToken = process.env.GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN?.trim()
  const serviceAccount = process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON?.trim()
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  const siteUrl = process.env.GOOGLE_SEARCH_CONSOLE_SITE_URL?.trim()

  const missing: string[] = []
  if (!siteUrl) missing.push("GOOGLE_SEARCH_CONSOLE_SITE_URL")
  if (refreshToken) {
    if (!clientId) missing.push("GOOGLE_CLIENT_ID")
    if (!clientSecret) missing.push("GOOGLE_CLIENT_SECRET")
  } else if (!serviceAccount) {
    missing.push("GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN ou GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON")
  }

  return {
    configured: missing.length === 0,
    siteUrl: siteUrl ?? null,
    hasRefreshToken: Boolean(refreshToken),
    hasServiceAccount: Boolean(serviceAccount),
    missing,
  }
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
}

async function getTokenFromRefreshToken(): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const refreshToken = process.env.GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Identifiants OAuth2 Search Console incomplets")
  }

  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(`Échange de jeton Search Console refusé (${response.status}) ${detail.slice(0, 200)}`)
  }

  const data = (await response.json()) as { access_token?: string; expires_in?: number }
  if (!data.access_token) throw new Error("Aucun access_token retourné par Google")
  return data.access_token
}

async function getTokenFromServiceAccount(): Promise<string> {
  const raw = process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON
  if (!raw) throw new Error("Compte de service Search Console non configuré")

  let parsed: { client_email?: string; private_key?: string }
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error("GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON n'est pas un JSON valide")
  }
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error("Le compte de service doit contenir client_email et private_key")
  }

  const now = Math.floor(Date.now() / 1000)
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: parsed.client_email,
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
      aud: TOKEN_ENDPOINT,
      exp: now + 3600,
      iat: now,
    })
  )

  const { createSign } = await import("crypto")
  const signer = createSign("RSA-SHA256")
  signer.update(`${header}.${payload}`)
  signer.end()
  const signature = signer
    .sign(parsed.private_key)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")

  const assertion = `${header}.${payload}.${signature}`
  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    cache: "no-store",
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(`Jeton du compte de service refusé (${response.status}) ${detail.slice(0, 200)}`)
  }
  const data = (await response.json()) as { access_token?: string }
  if (!data.access_token) throw new Error("Aucun access_token retourné par Google")
  return data.access_token
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token
  }
  const token = process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON
    ? await getTokenFromServiceAccount()
    : await getTokenFromRefreshToken()
  cachedToken = { token, expiresAt: Date.now() + 50 * 60_000 }
  return token
}

export function invalidateSearchConsoleToken(): void {
  cachedToken = null
}

export type SearchConsoleRow = {
  keys: string[]
  clicks: number
  impressions: number
  ctr: number
  position: number
}

async function query(
  siteUrl: string,
  body: Record<string, unknown>
): Promise<SearchConsoleRow[]> {
  const token = await getAccessToken()
  const response = await fetch(
    `${API_BASE}/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    }
  )

  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(
      `Search Console a refusé la requête (${response.status}) ${detail.slice(0, 300)}`
    )
  }

  const data = (await response.json()) as { rows?: SearchConsoleRow[] }
  return data.rows ?? []
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export type SearchConsolePerformance = {
  siteUrl: string
  from: string
  to: string
  totals: { clicks: number; impressions: number; ctr: number; position: number }
  daily: Array<{ date: string; clicks: number; impressions: number; ctr: number; position: number }>
  queries: Array<{ query: string; clicks: number; impressions: number; ctr: number; position: number }>
  pages: Array<{ page: string; clicks: number; impressions: number; ctr: number; position: number }>
  countries: Array<{ country: string; clicks: number; impressions: number; ctr: number; position: number }>
  devices: Array<{ device: string; clicks: number; impressions: number; ctr: number; position: number }>
}

export type SearchConsoleResult =
  | { status: "not_configured"; config: SearchConsoleConfig }
  | { status: "error"; message: string }
  | { status: "ok"; data: SearchConsolePerformance }

/**
 * Récupère les performances de recherche.
 *
 * Google publie les données avec un décalage de 2 à 3 jours : la fenêtre est
 * donc décalée d'autant et annoncée explicitement dans la réponse.
 */
export async function getSearchConsolePerformance(
  from: Date,
  to: Date
): Promise<SearchConsoleResult> {
  const config = getSearchConsoleConfig()
  if (!config.configured || !config.siteUrl) {
    return { status: "not_configured", config }
  }

  // Décalage de 3 jours pour laisser Google consolider les données.
  const laggedTo = new Date(to.getTime() - 2 * 86_400_000)
  const laggedFrom = new Date(from.getTime())
  if (laggedTo.getTime() <= laggedFrom.getTime()) {
    return {
      status: "ok",
      data: {
        siteUrl: config.siteUrl,
        from: formatDate(laggedFrom),
        to: formatDate(laggedTo),
        totals: { clicks: 0, impressions: 0, ctr: 0, position: 0 },
        daily: [],
        queries: [],
        pages: [],
        countries: [],
        devices: [],
      },
    }
  }

  const fromStr = formatDate(laggedFrom)
  const toStr = formatDate(laggedTo)
  const range = { startDate: fromStr, endDate: toStr }

  try {
    const [dailyRows, queryRows, pageRows, countryRows, deviceRows] = await Promise.all([
      query(config.siteUrl, { ...range, dimensions: ["date"], rowLimit: 366 }),
      query(config.siteUrl, { ...range, dimensions: ["query"], rowLimit: 100 }),
      query(config.siteUrl, { ...range, dimensions: ["page"], rowLimit: 100 }),
      query(config.siteUrl, { ...range, dimensions: ["country"], rowLimit: 40 }),
      query(config.siteUrl, { ...range, dimensions: ["device"], rowLimit: 5 }),
    ])

    const totals = {
      clicks: dailyRows.reduce((sum, row) => sum + row.clicks, 0),
      impressions: dailyRows.reduce((sum, row) => sum + row.impressions, 0),
      ctr: 0,
      position: 0,
    }
    totals.ctr = totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0
    totals.position =
      dailyRows.length > 0
        ? dailyRows.reduce((sum, row) => sum + row.position, 0) / dailyRows.length
        : 0

    const mapRow = (row: SearchConsoleRow) => ({
      key: row.keys[0] ?? "",
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: row.ctr * 100,
      position: row.position,
    })

    return {
      status: "ok",
      data: {
        siteUrl: config.siteUrl,
        from: fromStr,
        to: toStr,
        totals,
        daily: dailyRows
          .map((row) => ({
            date: row.keys[0] ?? "",
            clicks: row.clicks,
            impressions: row.impressions,
            ctr: row.ctr * 100,
            position: row.position,
          }))
          .sort((a, b) => a.date.localeCompare(b.date)),
        queries: queryRows.map((row) => {
          const { key, ...rest } = mapRow(row)
          return { query: key, ...rest }
        }),
        pages: pageRows.map((row) => {
          const { key, ...rest } = mapRow(row)
          return { page: key, ...rest }
        }),
        countries: countryRows.map((row) => {
          const { key, ...rest } = mapRow(row)
          return { country: key, ...rest }
        }),
        devices: deviceRows.map((row) => {
          const { key, ...rest } = mapRow(row)
          return { device: key, ...rest }
        }),
      },
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue"
    console.error("[search-console]", message)
    return { status: "error", message }
  }
}

export async function listSearchConsoleSites(): Promise<
  { status: "ok"; sites: string[] } | { status: "error"; message: string } | { status: "not_configured" }
> {
  const config = getSearchConsoleConfig()
  if (!config.configured) return { status: "not_configured" }
  try {
    const token = await getAccessToken()
    const response = await fetch(`${API_BASE}/sites`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
    if (!response.ok) {
      return { status: "error", message: `Liste des sites refusée (${response.status})` }
    }
    const data = (await response.json()) as { siteEntry?: Array<{ siteUrl: string }> }
    return { status: "ok", sites: (data.siteEntry ?? []).map((entry) => entry.siteUrl) }
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Erreur inconnue",
    }
  }
}
