/**
 * Helpers partagés du module « Statistiques et Analytics ».
 *
 * Ce module ne dépend d'aucune librairie serveur : il est utilisé à la fois
 * par les routes API d'agrégation et par l'interface du dashboard admin.
 * Les périodes, libellés et arrondis y sont définis une seule fois pour
 * garantir des résultats identiques partout.
 */

export const STATS_PERIODS = ["today", "7", "30", "90", "year", "custom"] as const
export type StatsPeriodKey = (typeof STATS_PERIODS)[number]

export const DEFAULT_STATS_PERIOD: StatsPeriodKey = "30"

export function isStatsPeriodKey(value: unknown): value is StatsPeriodKey {
  return typeof value === "string" && (STATS_PERIODS as readonly string[]).includes(value)
}

export const STATS_PERIOD_LABELS: Record<StatsPeriodKey, string> = {
  today: "Aujourd'hui",
  "7": "7 derniers jours",
  "30": "30 derniers jours",
  "90": "90 derniers jours",
  year: "Cette année",
  custom: "Période personnalisée",
}

export type StatsRange = {
  key: StatsPeriodKey
  from: Date
  /** Borne de fin exclusive. */
  to: Date
  /** Bornes de la période précédente (même durée). */
  previousFrom: Date
  previousTo: Date
  days: number
  label: string
  fromInput: string
  toInput: string
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function startOfNextDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
}

export function dayKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function toDateInputValue(date: Date): string {
  return dayKey(date)
}

export function parseDateInput(value?: string | null): Date | null {
  if (!value) return null
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

const MAX_CUSTOM_RANGE_DAYS = 366

/**
 * Résout une période depuis les paramètres d'URL.
 * Les dates personnalisées invalides retombent sur 30 jours, jamais sur une
 * erreur serveur, et la période personnalisée est plafonnée à 366 jours.
 */
export function resolveStatsRange(
  period?: string | null,
  fromInput?: string | null,
  toInput?: string | null,
  now: Date = new Date()
): StatsRange {
  let key: StatsPeriodKey = isStatsPeriodKey(period) ? period : DEFAULT_STATS_PERIOD

  let from: Date = startOfDay(now)
  let to: Date = startOfNextDay(now)

  if (key === "custom") {
    const parsedFrom = parseDateInput(fromInput)
    const parsedTo = parseDateInput(toInput)
    if (!parsedFrom || !parsedTo || parsedFrom.getTime() > parsedTo.getTime()) {
      key = DEFAULT_STATS_PERIOD
    } else {
      from = startOfDay(parsedFrom)
      to = startOfNextDay(parsedTo)
      const spanDays = Math.ceil((to.getTime() - from.getTime()) / 86_400_000)
      if (spanDays > MAX_CUSTOM_RANGE_DAYS) {
        from = new Date(to.getTime() - MAX_CUSTOM_RANGE_DAYS * 86_400_000)
      }
    }
  }

  if (key === "today") {
    from = startOfDay(now)
    to = startOfNextDay(now)
  } else if (key === "year") {
    from = new Date(now.getFullYear(), 0, 1)
    to = startOfNextDay(now)
  } else if (key !== "custom" || !from || !to) {
    const days = key === "7" ? 7 : key === "90" ? 90 : 30
    from = startOfDay(new Date(now.getTime() - (days - 1) * 86_400_000))
    to = startOfNextDay(now)
  }

  const durationMs = Math.max(to.getTime() - from.getTime(), 86_400_000)
  const days = Math.max(1, Math.ceil(durationMs / 86_400_000))
  const previousFrom = new Date(from.getTime() - durationMs)
  const previousTo = new Date(from.getTime())

  return {
    key,
    from,
    to,
    previousFrom,
    previousTo,
    days,
    label: STATS_PERIOD_LABELS[key],
    fromInput: toDateInputValue(from),
    toInput: toDateInputValue(new Date(to.getTime() - 86_400_000)),
  }
}

export type StatsRangeParams = {
  period?: string | null
  from?: string | null
  to?: string | null
}

export function resolveStatsRangeFromSearchParams(
  searchParams: URLSearchParams,
  now: Date = new Date()
): StatsRange {
  return resolveStatsRange(
    searchParams.get("period"),
    searchParams.get("from"),
    searchParams.get("to"),
    now
  )
}

/* --------------------------------- Formatage -------------------------------- */

export function formatNumber(value: number): string {
  return Number.isFinite(value) ? Math.round(value).toLocaleString("fr-FR") : "0"
}

export function formatPercent(value: number, digits = 1): string {
  const safe = Number.isFinite(value) ? value : 0
  return `${safe.toFixed(digits).replace(".", ",")} %`
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 s"
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, "0")} min`
  if (minutes > 0) return `${minutes} min ${String(secs).padStart(2, "0")} s`
  return `${secs} s`
}

export function safeRate(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0
  }
  return (numerator / denominator) * 100
}

export type TrendDirection = "up" | "down" | "flat" | "none"

export type MetricTrend = {
  /** Variation en pourcentage, null si la période précédente est vide. */
  change: number | null
  direction: TrendDirection
  previous: number
}

/**
 * Calcule l'évolution d'un indicateur par rapport à la période précédente.
 * Une base à zéro n'affiche aucune variation plutôt qu'un « +100 % » trompeur.
 */
export function computeTrend(current: number, previous: number): MetricTrend {
  if (!Number.isFinite(previous) || previous === 0) {
    return {
      change: current === 0 ? 0 : null,
      direction: current === 0 ? "flat" : "none",
      previous: Number.isFinite(previous) ? previous : 0,
    }
  }
  const change = ((current - previous) / previous) * 100
  const rounded = Math.round(change * 10) / 10
  return {
    change: rounded,
    direction: rounded > 0.05 ? "up" : rounded < -0.05 ? "down" : "flat",
    previous,
  }
}

/* ------------------------------ Séries temporelles ----------------------------- */

export type SeriesBucket = {
  key: string
  label: string
  start: Date
}

/** Construit une série continue de jours (aucun trou même sans événement). */
export function buildDayBuckets(from: Date, to: Date): SeriesBucket[] {
  const buckets: SeriesBucket[] = []
  const cursor = startOfDay(from)
  while (cursor.getTime() < to.getTime()) {
    buckets.push({
      key: dayKey(cursor),
      label: cursor.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }),
      start: new Date(cursor),
    })
    cursor.setDate(cursor.getDate() + 1)
  }
  return buckets
}

/** Agrège en semaines ou en mois pour les longues périodes. */
export function buildBucketsForRange(
  from: Date,
  to: Date,
  granularity: "day" | "week" | "month"
): SeriesBucket[] {
  if (granularity === "day") return buildDayBuckets(from, to)

  const buckets: SeriesBucket[] = []
  if (granularity === "month") {
    const cursor = new Date(from.getFullYear(), from.getMonth(), 1)
    while (cursor.getTime() < to.getTime()) {
      buckets.push({
        key: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`,
        label: cursor.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" }),
        start: new Date(cursor),
      })
      cursor.setMonth(cursor.getMonth() + 1)
    }
    return buckets
  }

  // Semaine ISO démarrant le lundi.
  const cursor = startOfDay(from)
  const offset = (cursor.getDay() + 6) % 7
  cursor.setDate(cursor.getDate() - offset)
  while (cursor.getTime() < to.getTime()) {
    buckets.push({
      key: dayKey(cursor),
      label: `Sem. ${cursor.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}`,
      start: new Date(cursor),
    })
    cursor.setDate(cursor.getDate() + 7)
  }
  return buckets
}

export function bucketKeyForDate(
  date: Date,
  granularity: "day" | "week" | "month"
): string {
  if (granularity === "month") {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
  }
  if (granularity === "week") {
    const cursor = startOfDay(date)
    const offset = (cursor.getDay() + 6) % 7
    cursor.setDate(cursor.getDate() - offset)
    return dayKey(cursor)
  }
  return dayKey(date)
}

export const WEEKDAY_LABELS = [
  "Dimanche",
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
] as const

/** Libellé lisible d'une route technique. */
const PATH_LABELS: Record<string, string> = {
  "/": "Accueil",
  "/resultats-recherche": "Résultats de recherche",
  "/recherche-publique": "Recherche publique",
  "/disponibilite": "Détail d'une disponibilité",
  "/a-propos": "À propos",
  "/services": "Services",
  "/contact": "Contact",
  "/devenir-vendeur": "Devenir vendeur",
  "/connexion": "Connexion",
  "/inscription": "Inscription",
  "/dashboard": "Tableau de bord",
  "/dashboard/client": "Espace client",
  "/dashboard/vendeur": "Espace vendeur",
  "/dashboard/admin": "Espace administrateur",
}

export function pageLabel(path: string | null | undefined): string {
  if (!path) return "Inconnu"
  const clean = path.split("?")[0]
  if (PATH_LABELS[clean]) return PATH_LABELS[clean]
  if (clean.startsWith("/disponibilite/")) return "Détail d'une disponibilité"
  if (clean.startsWith("/dashboard/admin")) return "Administration"
  const segment = clean.split("/").filter(Boolean).pop() ?? clean
  return segment
    .replace(/-/g, " ")
    .replace(/^\w/, (letter) => letter.toUpperCase())
}

/** Nettoie un libellé (retourne null si vide). */
export function cleanLabel(value: string | null | undefined, max = 80): string | null {
  if (!value) return null
  const trimmed = value.trim().slice(0, max)
  return trimmed.length > 0 ? trimmed : null
}

/* ------------------------------- Sources de trafic ------------------------------ */

export const STATS_SOURCE_CATEGORIES = [
  "search",
  "direct",
  "social",
  "referral",
  "campaign",
  "unknown",
] as const
export type StatsSourceCategory = (typeof STATS_SOURCE_CATEGORIES)[number]

export const STATS_SOURCE_LABELS: Record<StatsSourceCategory, string> = {
  search: "Recherche organique",
  direct: "Accès direct",
  social: "Réseaux sociaux",
  referral: "Sites référents",
  campaign: "Campagnes publicitaires",
  unknown: "Trafic non identifié",
}

const SEARCH_HOSTS = [
  "google.",
  "bing.",
  "yahoo.",
  "duckduckgo.",
  "qwant.",
  "ecosia.",
  "yandex.",
  "baidu.",
  "startpage.",
  "search.brave.",
]

const SOCIAL_HOSTS = [
  "facebook.",
  "fb.",
  "instagram.",
  "twitter.",
  "x.com",
  "t.co",
  "linkedin.",
  "youtube.",
  "youtu.be",
  "tiktok.",
  "snapchat.",
  "whatsapp.",
  "wa.me",
  "telegram.",
  "t.me",
  "pinterest.",
  "reddit.",
  "threads.",
]

const CAMPAIGN_MEDIUMS = [
  "cpc",
  "ppc",
  "paid",
  "paidsearch",
  "display",
  "banner",
  "cpm",
  "ads",
  "ad",
  "sponsored",
  "email",
]

export function referrerHost(referrer: string | null | undefined): string | null {
  if (!referrer) return null
  const trimmed = referrer.trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed).hostname.toLowerCase() || null
  } catch {
    // Les referrers stockés côté serveur peuvent être un simple host.
    const candidate = trimmed.split("/")[0].toLowerCase()
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(candidate) ? candidate : null
  }
}

const INTERNAL_HOSTS = ["gazpoints.com", "localhost", "127.0.0.1"]

function isInternalHost(host: string): boolean {
  return INTERNAL_HOSTS.some(
    (internal) => host === internal || host.endsWith(`.${internal}`)
  )
}

/** Classe la source d'un visiteur : UTM prioritaire, puis referrer, sinon direct. */
export function classifyStatsSource(input: {
  referrer?: string | null
  utmSource?: string | null
  utmMedium?: string | null
  utmCampaign?: string | null
}): StatsSourceCategory {
  const medium = (input.utmMedium ?? "").toLowerCase().trim()
  const source = (input.utmSource ?? "").toLowerCase().trim()
  const campaign = (input.utmCampaign ?? "").toLowerCase().trim()

  if (source || campaign || CAMPAIGN_MEDIUMS.includes(medium)) return "campaign"

  const host = referrerHost(input.referrer)
  if (!host) {
    if (!input.referrer) return "direct"
    return "unknown"
  }
  // Navigation interne : le referrer est une page du site, pas une source.
  if (isInternalHost(host)) return "direct"
  if (SEARCH_HOSTS.some((pattern) => host.includes(pattern))) return "search"
  if (SOCIAL_HOSTS.some((pattern) => host.includes(pattern))) return "social"
  return "referral"
}

/* --------------------------------- Devices ---------------------------------- */

export const DEVICE_CATEGORIES = ["mobile", "tablet", "desktop", "unknown"] as const
export type DeviceCategory = (typeof DEVICE_CATEGORIES)[number]

export const DEVICE_LABELS: Record<DeviceCategory, string> = {
  mobile: "Téléphones mobiles",
  tablet: "Tablettes",
  desktop: "Ordinateurs",
  unknown: "Non identifié",
}

export function parseUserAgent(ua: string | null | undefined): {
  device: DeviceCategory
  os: string
  browser: string
} {
  if (!ua) return { device: "unknown", os: "Inconnu", browser: "Inconnu" }
  const lower = ua.toLowerCase()

  const isTablet = /ipad|tablet|playbook|kindle|silk/.test(lower)
  const isMobile =
    !isTablet &&
    /mobi|android|iphone|ipod|palm|windows phone|iemobile|blackberry|opera mini/.test(lower)
  const device: DeviceCategory = isTablet ? "tablet" : isMobile ? "mobile" : "desktop"

  let os = "Inconnu"
  if (lower.includes("android")) os = "Android"
  else if (/iphone|ipad|ipod/.test(lower)) os = "iOS"
  else if (lower.includes("windows phone")) os = "Windows Phone"
  else if (lower.includes("windows")) os = "Windows"
  else if (lower.includes("mac os") || lower.includes("macos")) os = "macOS"
  else if (lower.includes("cros")) os = "Chrome OS"
  else if (lower.includes("linux")) os = "Linux"

  let browser = "Inconnu"
  if (lower.includes("edg/") || lower.includes("edge/")) browser = "Edge"
  else if (lower.includes("samsungbrowser")) browser = "Samsung Internet"
  else if (lower.includes("opr/") || lower.includes("opera")) browser = "Opera"
  else if (lower.includes("firefox") || lower.includes("fxios")) browser = "Firefox"
  else if (lower.includes("chrome") || lower.includes("crios")) browser = "Chrome"
  else if (lower.includes("safari")) browser = "Safari"

  return { device, os, browser }
}

/* --------------------------------- Geo -------------------------------------- */

/**
 * Déduit une zone à partir de la langue préférée du navigateur.
 *
 * Aucune adresse IP n'est stockée ni géolocalisée : c'est une approximation
 * volontairement grossière et sans donnée personnelle, utile uniquement pour
 * la répartition par pays/région.
 */
export function localeToZone(locale: string | null | undefined): {
  country: string
  region: string
} {
  if (!locale) return { country: "Non identifié", region: "Non identifié" }
  const normalized = locale.replace("_", "-")
  const [language, regionPart] = normalized.split("-")
  const languageLower = (language ?? "").toLowerCase()
  const region = (regionPart ?? "").toUpperCase()

  if (region === "CM" || languageLower === "fr" && !region) {
    return { country: "Cameroun", region: "Afrique centrale" }
  }

  const regionByCountry: Record<string, string> = {
    CM: "Afrique centrale",
    GA: "Afrique centrale",
    CG: "Afrique centrale",
    TD: "Afrique centrale",
    CF: "Afrique centrale",
    GQ: "Afrique centrale",
    NG: "Afrique de l'Ouest",
    GH: "Afrique de l'Ouest",
    CI: "Afrique de l'Ouest",
    SN: "Afrique de l'Ouest",
    ML: "Afrique de l'Ouest",
    BF: "Afrique de l'Ouest",
    TG: "Afrique de l'Ouest",
    BJ: "Afrique de l'Ouest",
    NE: "Afrique de l'Ouest",
    FR: "Europe",
    BE: "Europe",
    CH: "Europe",
    CA: "Amérique du Nord",
    US: "Amérique du Nord",
    GB: "Europe",
    DE: "Europe",
    ES: "Europe",
    IT: "Europe",
    NL: "Europe",
    PT: "Europe",
  }

  const COUNTRY_NAMES: Record<string, string> = {
    CM: "Cameroun",
    GA: "Gabon",
    CG: "Congo",
    TD: "Tchad",
    CF: "République centrafricaine",
    GQ: "Guinée équatoriale",
    NG: "Nigéria",
    GH: "Ghana",
    CI: "Côte d'Ivoire",
    SN: "Sénégal",
    ML: "Mali",
    BF: "Burkina Faso",
    TG: "Togo",
    BJ: "Bénin",
    NE: "Niger",
    FR: "France",
    BE: "Belgique",
    CH: "Suisse",
    CA: "Canada",
    US: "États-Unis",
    GB: "Royaume-Uni",
    DE: "Allemagne",
    ES: "Espagne",
    IT: "Italie",
    NL: "Pays-Bas",
    PT: "Portugal",
  }

  if (region && COUNTRY_NAMES[region]) {
    return { country: COUNTRY_NAMES[region], region: regionByCountry[region] ?? "Autre" }
  }
  if (languageLower === "fr") return { country: "Francophonie", region: "Non identifié" }
  if (languageLower === "en") return { country: "Anglophonie", region: "Non identifié" }
  return { country: "Non identifié", region: "Non identifié" }
}

/* ------------------------------ Nettoyage API -------------------------------- */

export function serializeStatsError(message: string): { error: string } {
  return { error: message }
}
