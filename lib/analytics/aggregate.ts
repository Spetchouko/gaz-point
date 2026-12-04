/**
 * Agrégations du module Statistiques et Analytics.
 *
 * Toutes les valeurs sont calculées à partir des événements réellement
 * enregistrés dans `traffic_event`. Aucune donnée n'est inventée : si une
 * période ne contient aucun événement, les indicateurs valent zéro et les
 * séries restent vides.
 *
 * Les événements sont volontairement limités aux colonnes nécessaires et
 * plafonnés côté route API pour éviter de transférer de gros volumes.
 */

import {
  bucketKeyForDate,
  buildBucketsForRange,
  classifyStatsSource,
  computeTrend,
  dayKey,
  localeToZone,
  pageLabel,
  parseUserAgent,
  safeRate,
  startOfDay,
  type DeviceCategory,
  type MetricTrend,
  type StatsRange,
  type StatsSourceCategory,
} from "./stats"

export type StatsEvent = {
  id: string
  eventType: string
  path: string | null
  referrer: string | null
  utmSource: string | null
  utmMedium: string | null
  utmCampaign: string | null
  sessionId: string | null
  userId: string | null
  userAgent: string | null
  locale: string | null
  createdAt: Date
}

export const MAX_STATS_EVENTS = 60_000
/** Un visiteur est « actif » s'il a émis un événement dans cette fenêtre. */
export const ACTIVE_VISITOR_WINDOW_MS = 5 * 60_000

/* ------------------------------- Helpers ---------------------------------- */

function sessionKey(event: StatsEvent): string {
  return event.sessionId ?? `event:${event.id}`
}

/**
 * Identité visitor : l'utilisateur connecté prime, sinon la session anonyme.
 * Les deux séries « visiteurs » et « sessions » restent donc distinctes dès
 * qu'un utilisateur authentifié navigue sur plusieurs sessions.
 */
function visitorKey(event: StatsEvent): string {
  return event.userId ? `user:${event.userId}` : `session:${sessionKey(event)}`
}

/** Une visite se termine après 30 minutes sans activité (convention analytics). */
export const SESSION_INACTIVITY_MS = 30 * 60_000

export type SessionSummary = {
  /** Identifiant unique du segment de visite. */
  key: string
  /** Identifiant visiteur d'origine (sessionId), utilisé pour « nouveau / récurrent ». */
  baseKey: string
  events: StatsEvent[]
  firstAt: number
  lastAt: number
  pageviews: number
  distinctPaths: number
  entryPath: string | null
  exitPath: string | null
}

/**
 * Découpe les événements en visites réelles.
 *
 * Un `sessionId` peut vivre plusieurs jours (localStorage, onglets restaurés) :
 * on le traite donc comme une identité visiteur et on coupe la visite après
 * `SESSION_INACTIVITY_MS` sans événement. Sans ce découpage, la durée moyenne
 * de visite et le taux de rebond seraient absurdes sur les données historiques.
 */
export function sessionizeEvents(events: StatsEvent[]): {
  sessions: SessionSummary[]
  sessionByEvent: Map<string, string>
} {
  const byVisitor = new Map<string, StatsEvent[]>()
  for (const event of events) {
    const baseKey = sessionKey(event)
    const list = byVisitor.get(baseKey)
    if (list) list.push(event)
    else byVisitor.set(baseKey, [event])
  }

  const sessions: SessionSummary[] = []
  const sessionByEvent = new Map<string, string>()

  for (const [baseKey, list] of byVisitor) {
    list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    let current: SessionSummary | null = null
    let index = 0

    for (const event of list) {
      const timestamp = event.createdAt.getTime()
      if (!current || timestamp - current.lastAt > SESSION_INACTIVITY_MS) {
        current = {
          key: index === 0 ? baseKey : `${baseKey}#${index}`,
          baseKey,
          events: [],
          firstAt: timestamp,
          lastAt: timestamp,
          pageviews: 0,
          distinctPaths: 0,
          entryPath: null,
          exitPath: null,
        }
        sessions.push(current)
        index += 1
      }
      current.events.push(event)
      current.lastAt = timestamp
      sessionByEvent.set(event.id, current.key)
    }
  }

  for (const session of sessions) {
    const pageviews = session.events.filter((event) => event.eventType === "pageview")
    const paths = new Set(pageviews.map((event) => event.path).filter(Boolean))
    session.pageviews = pageviews.length
    session.distinctPaths = paths.size
    session.entryPath = pageviews[0]?.path ?? session.events[0]?.path ?? null
    session.exitPath =
      pageviews[pageviews.length - 1]?.path ??
      session.events[session.events.length - 1]?.path ??
      null
  }

  return { sessions, sessionByEvent }
}

/**
 * Regroupe les événements par visite et calcule les agrégats de session
 * (durée, pages vues, entrée, sortie). L'ordre chronologique est garanti.
 */
export function summarizeSessions(events: StatsEvent[]): SessionSummary[] {
  return sessionizeEvents(events).sessions
}

export type Totals = {
  uniqueVisitors: number
  visits: number
  pageviews: number
  activeVisitors: number
  averageSessionSeconds: number
  bounceRate: number
  newVisitors: number
  returningVisitors: number
  pagesPerVisit: number
  averagePageSeconds: number
  events: number
}

export function computeTotals(
  events: StatsEvent[],
  firstSeenBySession: Map<string, number>,
  referenceTime: Date = new Date()
): Totals {
  const sessions = summarizeSessions(events)
  const pageviews = events.filter((event) => event.eventType === "pageview").length
  const uniqueVisitorKeys = new Set(events.map(visitorKey))

  let totalDurationMs = 0
  let boundedSessions = 0
  let bounced = 0
  let newVisitors = 0
  let returningVisitors = 0
  let activeVisitors = 0

  const activeThreshold = referenceTime.getTime() - ACTIVE_VISITOR_WINDOW_MS

  for (const session of sessions) {
    if (session.pageviews > 0) {
      boundedSessions += 1
      totalDurationMs += Math.max(0, session.lastAt - session.firstAt)
      if (session.pageviews === 1) bounced += 1
    }
    if (session.lastAt >= activeThreshold) activeVisitors += 1

    const firstSeen = firstSeenBySession.get(session.baseKey)
    if (firstSeen === undefined || firstSeen >= session.firstAt) newVisitors += 1
    else returningVisitors += 1
  }

  const visits = sessions.length
  const averageSessionSeconds =
    boundedSessions > 0 ? totalDurationMs / boundedSessions / 1000 : 0

  return {
    uniqueVisitors: uniqueVisitorKeys.size,
    visits,
    pageviews,
    activeVisitors,
    averageSessionSeconds,
    bounceRate: safeRate(bounced, boundedSessions),
    newVisitors,
    returningVisitors,
    pagesPerVisit: visits > 0 ? pageviews / visits : 0,
    averagePageSeconds: pageviews > 0 ? totalDurationMs / 1000 / pageviews : 0,
    events: events.length,
  }
}

export type TrendedTotals = Totals & {
  trends: {
    uniqueVisitors: MetricTrend
    visits: MetricTrend
    pageviews: MetricTrend
    activeVisitors: MetricTrend
    averageSessionSeconds: MetricTrend
    bounceRate: MetricTrend
    newVisitors: MetricTrend
    returningVisitors: MetricTrend
    pagesPerVisit: MetricTrend
    averagePageSeconds: MetricTrend
  }
}

export function withTrends(current: Totals, previous: Totals): TrendedTotals {
  return {
    ...current,
    trends: {
      uniqueVisitors: computeTrend(current.uniqueVisitors, previous.uniqueVisitors),
      visits: computeTrend(current.visits, previous.visits),
      pageviews: computeTrend(current.pageviews, previous.pageviews),
      activeVisitors: computeTrend(current.activeVisitors, previous.activeVisitors),
      averageSessionSeconds: computeTrend(
        current.averageSessionSeconds,
        previous.averageSessionSeconds
      ),
      bounceRate: computeTrend(current.bounceRate, previous.bounceRate),
      newVisitors: computeTrend(current.newVisitors, previous.newVisitors),
      returningVisitors: computeTrend(current.returningVisitors, previous.returningVisitors),
      pagesPerVisit: computeTrend(current.pagesPerVisit, previous.pagesPerVisit),
      averagePageSeconds: computeTrend(current.averagePageSeconds, previous.averagePageSeconds),
    },
  }
}

/* ----------------------------- Séries de trafic ---------------------------- */

export type TrafficPoint = {
  key: string
  label: string
  visitors: number
  sessions: number
  pageviews: number
}

export function buildTrafficSeries(
  events: StatsEvent[],
  range: StatsRange
): { granularity: "day" | "week" | "month"; points: TrafficPoint[] } {
  const granularity: "day" | "week" | "month" =
    range.days > 120 ? "month" : range.days > 45 ? "week" : "day"

  const buckets = buildBucketsForRange(range.from, range.to, granularity)
  const visitorsByBucket = new Map<string, Set<string>>()
  const sessionsByBucket = new Map<string, Set<string>>()
  const viewsByBucket = new Map<string, number>()
  const { sessionByEvent } = sessionizeEvents(events)

  for (const event of events) {
    if (event.eventType !== "pageview") continue
    const key = bucketKeyForDate(event.createdAt, granularity)
    if (!visitorsByBucket.has(key)) visitorsByBucket.set(key, new Set<string>())
    visitorsByBucket.get(key)!.add(visitorKey(event))
    if (!sessionsByBucket.has(key)) sessionsByBucket.set(key, new Set<string>())
    sessionsByBucket.get(key)!.add(sessionByEvent.get(event.id) ?? sessionKey(event))
    viewsByBucket.set(key, (viewsByBucket.get(key) ?? 0) + 1)
  }

  return {
    granularity,
    points: buckets.map((bucket) => ({
      key: bucket.key,
      label: bucket.label,
      visitors: visitorsByBucket.get(bucket.key)?.size ?? 0,
      sessions: sessionsByBucket.get(bucket.key)?.size ?? 0,
      pageviews: viewsByBucket.get(bucket.key) ?? 0,
    })),
  }
}

export type NewReturningPoint = {
  key: string
  label: string
  newVisitors: number
  returningVisitors: number
}

export function buildNewReturningSeries(
  events: StatsEvent[],
  firstSeenBySession: Map<string, number>,
  range: StatsRange
): NewReturningPoint[] {
  const buckets = buildBucketsForRange(range.from, range.to, "day")
  const byBucket = new Map<string, { newVisitors: Set<string>; returning: Set<string> }>()
  for (const bucket of buckets) {
    byBucket.set(bucket.key, { newVisitors: new Set<string>(), returning: new Set<string>() })
  }

  const seen = new Set<string>()
  const sorted = [...events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  for (const event of sorted) {
    if (event.eventType !== "pageview") continue
    const key = sessionKey(event)
    if (seen.has(key)) continue
    seen.add(key)
    const bucket = byBucket.get(dayKey(event.createdAt))
    if (!bucket) continue
    const firstSeen = firstSeenBySession.get(key)
    if (firstSeen === undefined || firstSeen >= event.createdAt.getTime()) {
      bucket.newVisitors.add(key)
    } else {
      bucket.returning.add(key)
    }
  }

  return buckets.map((bucket) => {
    const entry = byBucket.get(bucket.key)
    return {
      key: bucket.key,
      label: bucket.label,
      newVisitors: entry?.newVisitors.size ?? 0,
      returningVisitors: entry?.returning.size ?? 0,
    }
  })
}

/* --------------------------- Heures et jours ------------------------------ */

export type FrequencyPoint = { hour: number; label: string; visitors: number }
export type WeekdayPoint = { weekday: string; label: string; visitors: number }

export function buildHourlyFrequency(events: StatsEvent[]): FrequencyPoint[] {
  const perHour = Array.from({ length: 24 }, () => new Set<string>())
  for (const event of events) {
    if (event.eventType !== "pageview") continue
    perHour[event.createdAt.getHours()].add(sessionKey(event))
  }
  return perHour.map((set, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")} h`,
    visitors: set.size,
  }))
}

const WEEKDAY_SHORT = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"]

export function buildWeekdayFrequency(events: StatsEvent[]): WeekdayPoint[] {
  // Ordre lundi → dimanche pour une lecture naturelle.
  const order = [1, 2, 3, 4, 5, 6, 0]
  const perDay = new Map<number, Set<string>>()
  for (const index of order) perDay.set(index, new Set<string>())
  for (const event of events) {
    if (event.eventType !== "pageview") continue
    perDay.get(event.createdAt.getDay())?.add(sessionKey(event))
  }
  return order.map((index) => ({
    weekday: WEEKDAY_SHORT[index],
    label: WEEKDAY_SHORT[index],
    visitors: perDay.get(index)?.size ?? 0,
  }))
}

/* -------------------------------- Sources --------------------------------- */

export type SourcePoint = { source: StatsSourceCategory; label: string; visitors: number }

export function buildSourceBreakdown(
  sessions: SessionSummary[],
  labels: Record<StatsSourceCategory, string>
): SourcePoint[] {
  const counts = new Map<StatsSourceCategory, number>()
  for (const session of sessions) {
    const first = session.events[0]
    if (!first) continue
    const source = classifyStatsSource({
      referrer: first.referrer,
      utmSource: first.utmSource,
      utmMedium: first.utmMedium,
      utmCampaign: first.utmCampaign,
    })
    counts.set(source, (counts.get(source) ?? 0) + 1)
  }
  return (Object.keys(labels) as StatsSourceCategory[]).map((source) => ({
    source,
    label: labels[source],
    visitors: counts.get(source) ?? 0,
  }))
}

/* -------------------------------- Pages ---------------------------------- */

export type PageRow = {
  path: string
  label: string
  views: number
  visitors: number
  averageSeconds: number
  exitRate: number
  trend: MetricTrend
}

export type PageAggregate = {
  path: string
  views: number
  visitors: Set<string>
  /** Horodatages de vue, ordonnés, pour déduire le temps médian entre deux vues. */
  viewTimestamps: number[]
  exitCount: number
  previousViews: number
}

const MAX_PAGES = 500
/** On plafonne l'écart entre deux vues d'une même session (5 min) pour éviter les outliers. */
const MAX_PAGE_DWELL_MS = 5 * 60_000

export function buildPageTable(
  currentEvents: StatsEvent[],
  previousEvents: StatsEvent[],
  currentSessions: SessionSummary[]
): PageRow[] {
  const pages = new Map<string, PageAggregate>()
  const previousViews = new Map<string, number>()

  for (const event of previousEvents) {
    if (event.eventType !== "pageview" || !event.path) continue
    previousViews.set(event.path, (previousViews.get(event.path) ?? 0) + 1)
  }

  const exitByPath = new Map<string, number>()
  for (const session of currentSessions) {
    if (!session.exitPath) continue
    exitByPath.set(session.exitPath, (exitByPath.get(session.exitPath) ?? 0) + 1)
  }

  for (const event of currentEvents) {
    if (event.eventType !== "pageview" || !event.path) continue
    let aggregate = pages.get(event.path)
    if (!aggregate) {
      aggregate = {
        path: event.path,
        views: 0,
        visitors: new Set<string>(),
        viewTimestamps: [],
        exitCount: 0,
        previousViews: previousViews.get(event.path) ?? 0,
      }
      pages.set(event.path, aggregate)
    }
    aggregate.views += 1
    aggregate.visitors.add(sessionKey(event))
    aggregate.viewTimestamps.push(event.createdAt.getTime())
  }

  // Temps de consultation : écart entre cette vue et la suivante dans la même
  // session. La dernière vue d'une session n'a pas de successeur : elle est
  // exclue de la moyenne (pas de temps mesurable).
  const dwellByPath = new Map<string, number[]>()
  for (const session of currentSessions) {
    const pageviews = session.events.filter(
      (event) => event.eventType === "pageview" && event.path
    )
    for (let index = 0; index < pageviews.length - 1; index += 1) {
      const currentView = pageviews[index]
      const nextView = pageviews[index + 1]
      const dwell = Math.min(
        Math.max(0, nextView.createdAt.getTime() - currentView.createdAt.getTime()),
        MAX_PAGE_DWELL_MS
      )
      const path = currentView.path as string
      if (!dwellByPath.has(path)) dwellByPath.set(path, [])
      dwellByPath.get(path)!.push(dwell)
    }
  }

  const rows = Array.from(pages.values())
    .sort((a, b) => b.views - a.views)
    .slice(0, MAX_PAGES)
    .map((aggregate) => {
      const visitors = aggregate.visitors.size
      aggregate.exitCount = exitByPath.get(aggregate.path) ?? 0
      const dwells = dwellByPath.get(aggregate.path) ?? []
      const averageSeconds =
        dwells.length > 0
          ? dwells.reduce((sum, value) => sum + value, 0) / dwells.length / 1000
          : 0
      return {
        path: aggregate.path,
        label: pageLabel(aggregate.path),
        views: aggregate.views,
        visitors,
        averageSeconds,
        exitRate: safeRate(aggregate.exitCount, visitors),
        trend: computeTrend(aggregate.views, aggregate.previousViews),
      }
    })

  return rows
}

export type EntryExitRow = { path: string; label: string; sessions: number; rate: number }

export function buildEntryExit(
  sessions: SessionSummary[]
): { entries: EntryExitRow[]; exits: EntryExitRow[] } {
  const entries = new Map<string, number>()
  const exits = new Map<string, number>()
  let totalEntries = 0
  let totalExits = 0

  for (const session of sessions) {
    if (session.entryPath) {
      entries.set(session.entryPath, (entries.get(session.entryPath) ?? 0) + 1)
      totalEntries += 1
    }
    if (session.exitPath) {
      exits.set(session.exitPath, (exits.get(session.exitPath) ?? 0) + 1)
      totalExits += 1
    }
  }

  const toRows = (map: Map<string, number>, total: number): EntryExitRow[] =>
    Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([path, count]) => ({
        path,
        label: pageLabel(path),
        sessions: count,
        rate: safeRate(count, total),
      }))

  return {
    entries: toRows(entries, totalEntries),
    exits: toRows(exits, totalExits),
  }
}

export type JourneyStep = {
  from: string
  fromLabel: string
  to: string
  toLabel: string
  count: number
}

/** Principaux parcours : transitions page → page les plus fréquentes. */
export function buildJourneys(sessions: SessionSummary[]): JourneyStep[] {
  const transitions = new Map<string, { from: string; to: string; count: number }>()

  for (const session of sessions) {
    const paths = session.events
      .filter((event) => event.eventType === "pageview" && event.path)
      .map((event) => event.path as string)
    for (let index = 0; index < paths.length - 1; index += 1) {
      const from = paths[index]
      const to = paths[index + 1]
      if (from === to) continue
      const key = `${from}→${to}`
      const entry = transitions.get(key) ?? { from, to, count: 0 }
      entry.count += 1
      transitions.set(key, entry)
    }
  }

  return Array.from(transitions.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((entry) => ({
      ...entry,
      fromLabel: pageLabel(entry.from),
      toLabel: pageLabel(entry.to),
    }))
}

/* ------------------------------- Appareils -------------------------------- */

export type BreakdownRow = { key: string; label: string; visitors: number; share: number }

export function buildDeviceBreakdown(
  sessions: SessionSummary[],
  labels: Record<DeviceCategory, string>
): BreakdownRow[] {
  const counts = new Map<DeviceCategory, number>()
  for (const session of sessions) {
    const { device } = parseUserAgent(session.events[0]?.userAgent)
    counts.set(device, (counts.get(device) ?? 0) + 1)
  }
  const total = sessions.length
  return (Object.keys(labels) as DeviceCategory[])
    .map((device) => {
      const visitors = counts.get(device) ?? 0
      return {
        key: device,
        label: labels[device],
        visitors,
        share: safeRate(visitors, total),
      }
    })
    .filter((row) => row.visitors > 0)
}

export function buildTechBreakdown(
  sessions: SessionSummary[],
  key: "browser" | "os"
): BreakdownRow[] {
  const counts = new Map<string, number>()
  for (const session of sessions) {
    const parsed = parseUserAgent(session.events[0]?.userAgent)
    const value = parsed[key]
    counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  const total = sessions.length
  return Array.from(counts.entries())
    .map(([label, visitors]) => ({
      key: label,
      label,
      visitors,
      share: safeRate(visitors, total),
    }))
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, 8)
}

export function buildGeoBreakdown(
  sessions: SessionSummary[]
): { countries: BreakdownRow[]; regions: BreakdownRow[] } {
  const countries = new Map<string, number>()
  const regions = new Map<string, number>()

  for (const session of sessions) {
    const zone = localeToZone(session.events[0]?.locale)
    countries.set(zone.country, (countries.get(zone.country) ?? 0) + 1)
    regions.set(zone.region, (regions.get(zone.region) ?? 0) + 1)
  }

  const total = sessions.length
  const toRows = (map: Map<string, number>): BreakdownRow[] =>
    Array.from(map.entries())
      .map(([label, visitors]) => ({
        key: label,
        label,
        visitors,
        share: safeRate(visitors, total),
      }))
      .sort((a, b) => b.visitors - a.visitors)
      .slice(0, 12)

  return { countries: toRows(countries), regions: toRows(regions) }
}

/* ------------------------------- UTM -------------------------------------- */

export type UtmRow = {
  source: string
  medium: string
  campaign: string
  sessions: number
}

export function buildUtmBreakdown(sessions: SessionSummary[]): UtmRow[] {
  const map = new Map<string, UtmRow>()
  for (const session of sessions) {
    const first = session.events[0]
    if (!first?.utmSource && !first?.utmMedium && !first?.utmCampaign) continue
    const source = first.utmSource ?? "(non défini)"
    const medium = first.utmMedium ?? "(non défini)"
    const campaign = first.utmCampaign ?? "(non défini)"
    const key = `${source}|${medium}|${campaign}`
    const entry = map.get(key) ?? { source, medium, campaign, sessions: 0 }
    entry.sessions += 1
    map.set(key, entry)
  }
  return Array.from(map.values())
    .sort((a, b) => b.sessions - a.sessions)
    .slice(0, 20)
}

/* ------------------------------ Événements -------------------------------- */

export type EventTypeStat = {
  type: string
  label: string
  events: number
  sessions: number
  previousEvents: number
  trend: MetricTrend
}

const EVENT_LABELS: Record<string, string> = {
  pageview: "Pages vues",
  page_view: "Pages vues",
  session_start: "Démarrage de session",
  session_ping: "Session active (heartbeat)",
  search: "Recherche",
  search_performed: "Recherche de gaz",
  search_results_viewed: "Consultation des résultats",
  availability_viewed: "Détail d'une disponibilité",
  reservation: "Réservation",
  reservation_clicked: "Clic sur réserver",
  signup: "Inscription",
  signup_started: "Inscription démarrée",
  signup_completed: "Inscription terminée",
  signin: "Connexion",
  email_verified: "Email vérifié",
  seller_signup_completed: "Inscription vendeur",
  sales_point_created: "Point de vente créé",
  availability_published: "Disponibilité publiée",
}

export function eventLabel(type: string): string {
  return EVENT_LABELS[type] ?? type.replace(/_/g, " ")
}

export function buildEventStats(
  currentEvents: StatsEvent[],
  previousEvents: StatsEvent[]
): EventTypeStat[] {
  const current = new Map<string, { events: number; sessions: Set<string> }>()
  const previous = new Map<string, number>()

  for (const event of currentEvents) {
    const entry = current.get(event.eventType) ?? { events: 0, sessions: new Set<string>() }
    entry.events += 1
    entry.sessions.add(sessionKey(event))
    current.set(event.eventType, entry)
  }
  for (const event of previousEvents) {
    previous.set(event.eventType, (previous.get(event.eventType) ?? 0) + 1)
  }

  return Array.from(current.entries())
    .map(([type, entry]) => ({
      type,
      label: eventLabel(type),
      events: entry.events,
      sessions: entry.sessions.size,
      previousEvents: previous.get(type) ?? 0,
      trend: computeTrend(entry.events, previous.get(type) ?? 0),
    }))
    .sort((a, b) => b.events - a.events)
}

/* ------------------------------ Conversions ------------------------------- */

export type ConversionRow = {
  key: string
  label: string
  count: number
  previousCount: number
  trend: MetricTrend
}

const CONVERSION_DEFINITIONS = [
  { key: "search_performed", label: "Recherches de disponibilités" },
  { key: "search_results_viewed", label: "Consultations des résultats" },
  { key: "availability_viewed", label: "Détails de disponibilité consultés" },
  { key: "reservation_clicked", label: "Clics sur réservation" },
  { key: "signup_completed", label: "Inscriptions clients" },
  { key: "signin", label: "Connexions" },
  { key: "seller_signup_completed", label: "Inscriptions vendeurs" },
  { key: "availability_published", label: "Disponibilités publiées" },
] as const

export function buildConversions(
  currentEvents: StatsEvent[],
  previousEvents: StatsEvent[]
): ConversionRow[] {
  const currentCounts = new Map<string, number>()
  const previousCounts = new Map<string, number>()
  for (const event of currentEvents) {
    currentCounts.set(event.eventType, (currentCounts.get(event.eventType) ?? 0) + 1)
  }
  for (const event of previousEvents) {
    previousCounts.set(event.eventType, (previousCounts.get(event.eventType) ?? 0) + 1)
  }
  return CONVERSION_DEFINITIONS.map((definition) => {
    const count = currentCounts.get(definition.key) ?? 0
    const previousCount = previousCounts.get(definition.key) ?? 0
    return {
      ...definition,
      count,
      previousCount,
      trend: computeTrend(count, previousCount),
    }
  })
}

/* ------------------------------- Divers ----------------------------------- */

export function mostFrequentPath(sessions: SessionSummary[]): string | null {
  const counts = new Map<string, number>()
  for (const session of sessions) {
    if (!session.entryPath) continue
    counts.set(session.entryPath, (counts.get(session.entryPath) ?? 0) + 1)
  }
  let best: string | null = null
  let bestCount = 0
  for (const [path, count] of counts) {
    if (count > bestCount) {
      best = path
      bestCount = count
    }
  }
  return best
}

export function totalPageviews(events: StatsEvent[]): number {
  return events.filter((event) => event.eventType === "pageview").length
}

export function eventsWithin(range: StatsRange, events: StatsEvent[]): StatsEvent[] {
  return events.filter(
    (event) =>
      event.createdAt.getTime() >= range.from.getTime() &&
      event.createdAt.getTime() < range.to.getTime()
  )
}

export function buildFirstSeenMap(events: StatsEvent[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const event of events) {
    const key = sessionKey(event)
    const timestamp = event.createdAt.getTime()
    const existing = map.get(key)
    if (existing === undefined || timestamp < existing) map.set(key, timestamp)
  }
  return map
}

export function startOfDaySafe(date: Date): Date {
  return startOfDay(date)
}
