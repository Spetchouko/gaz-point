/**
 * Types partagés entre les API d'agrégation et l'interface Statistiques.
 * Ils décrivent exactement les réponses JSON des routes
 * `/api/admin/statistiques/*`.
 */

export type StatsRangePayload = {
  key: string
  label: string
  from: string
  to: string
  days: number
  previousFrom?: string
  previousTo?: string
  fromInput?: string
  toInput?: string
}

export type MetricTrend = {
  change: number | null
  direction: "up" | "down" | "flat" | "none"
  previous: number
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

export type TrendedTotals = Totals & {
  trends: Record<keyof Omit<Totals, "events">, MetricTrend>
}

export type TrafficPoint = {
  key: string
  label: string
  visitors: number
  sessions: number
  pageviews: number
}

export type NewReturningPoint = {
  key: string
  label: string
  newVisitors: number
  returningVisitors: number
}

export type FrequencyPoint = { hour: number; label: string; visitors: number }
export type WeekdayPoint = { weekday: string; label: string; visitors: number }

export type SourcePoint = {
  source: string
  label: string
  visitors: number
}

export type PageRow = {
  path: string
  label: string
  views: number
  visitors: number
  averageSeconds: number
  exitRate: number
  trend: MetricTrend
}

export type EntryExitRow = {
  path: string
  label: string
  sessions: number
  rate: number
}

export type JourneyStep = {
  from: string
  fromLabel: string
  to: string
  toLabel: string
  count: number
}

export type EventTypeStat = {
  type: string
  label: string
  events: number
  sessions: number
  previousEvents: number
  trend: MetricTrend
}

export type ConversionRow = {
  key: string
  label: string
  count: number
  previousCount: number
  trend: MetricTrend
}

export type BreakdownRow = {
  key: string
  label: string
  visitors: number
  share: number
}

export type UtmRow = {
  source: string
  medium: string
  campaign: string
  sessions: number
}

export type PubliciteKpis = {
  impressions: number
  clicks: number
  conversions: number
  ctr: number
  conversionRate: number
}

export type OverviewResponse = {
  range: StatsRangePayload
  totals: TrendedTotals
  hasData: boolean
  truncated: boolean
  traffic: { granularity: "day" | "week" | "month"; points: TrafficPoint[] }
  newReturning: NewReturningPoint[]
  frequency: { hourly: FrequencyPoint[]; weekday: WeekdayPoint[] }
  sources: SourcePoint[]
}

export type BehaviorResponse = {
  range: StatsRangePayload
  hasData: boolean
  truncated: boolean
  totals: TrendedTotals
  entryExit: { entries: EntryExitRow[]; exits: EntryExitRow[] }
  journeys: JourneyStep[]
  events: EventTypeStat[]
  conversions: ConversionRow[]
  topPages: PageRow[]
}

export type PagesResponse = {
  range: StatsRangePayload
  rows: PageRow[]
  distribution: Array<{ path: string; label: string; views: number }>
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
  hasData: boolean
}

export type SeoMetadataPage = {
  route: string
  file: string
  group: "public" | "app"
  title: string | null
  description: string | null
  canonical: string | null
  robots: string | null
  titleLength: number
  descriptionLength: number
  hasTitle: boolean
  hasDescription: boolean
  titleTooLong: boolean
  titleTooShort: boolean
  descriptionTooLong: boolean
  descriptionTooShort: boolean
  indexable: boolean
  dynamic: boolean
  issues: string[]
}

export type SeoMetadataAudit = {
  generatedAt: string
  pages: SeoMetadataPage[]
  summary: {
    total: number
    complete: number
    missingTitle: number
    missingDescription: number
    duplicateTitles: number
    duplicateDescriptions: number
    tooLongTitles: number
    tooShortTitles: number
    tooLongDescriptions: number
    tooShortDescriptions: number
    indexable: number
    nonIndexable: number
    dynamicRoutes: number
  }
  duplicates: {
    titles: Array<{ value: string; routes: string[] }>
    descriptions: Array<{ value: string; routes: string[] }>
  }
  base: {
    titleTemplate: string | null
    defaultTitle: string | null
    defaultDescription: string | null
    siteUrl: string
  }
}

export type SearchConsoleConfig = {
  configured: boolean
  siteUrl: string | null
  hasRefreshToken: boolean
  hasServiceAccount: boolean
  missing: string[]
}

export type SearchConsoleRow = {
  clicks: number
  impressions: number
  ctr: number
  position: number
}

export type SearchConsolePerformance = {
  siteUrl: string
  from: string
  to: string
  totals: { clicks: number; impressions: number; ctr: number; position: number }
  daily: Array<{ date: string } & SearchConsoleRow>
  queries: Array<{ query: string } & SearchConsoleRow>
  pages: Array<{ page: string } & SearchConsoleRow>
  countries: Array<{ country: string } & SearchConsoleRow>
  devices: Array<{ device: string } & SearchConsoleRow>
}

export type SeoResponse = {
  range: StatsRangePayload
  metadata: SeoMetadataAudit
  searchConsole:
    | { status: "not_configured"; config: SearchConsoleConfig; availableSites: string[] }
    | { status: "ok"; data: SearchConsolePerformance; availableSites: string[] }
    | { status: "error"; message: string; config: SearchConsoleConfig }
}

export type GeographyResponse = {
  range: StatsRangePayload
  hasData: boolean
  visitors: number
  countries: BreakdownRow[]
  regions: BreakdownRow[]
  devices: BreakdownRow[]
  browsers: BreakdownRow[]
  operatingSystems: BreakdownRow[]
  sampling: { geoSource: "locale" }
}

export type PubliciteStatsPayload = {
  totals: PubliciteKpis
  byAd: Array<PubliciteKpis & { id: string; title: string; slot: string; status: string }>
  bySource: Array<{ source: string; label: string; clicks: number }>
  byConversion: Array<{ type: string; label: string; count: number }>
}

export type AcquisitionResponse = {
  range: StatsRangePayload
  hasData: boolean
  sources: SourcePoint[]
  utm: UtmRow[]
  publicite: PubliciteStatsPayload | null
}

export type StatsTab =
  | "overview"
  | "behavior"
  | "pages"
  | "seo"
  | "geography"
  | "acquisition"
