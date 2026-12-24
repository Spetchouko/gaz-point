import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { db } from "@/db"
import { trafficEvent } from "@/db/schema"
import { RateLimiter } from "@/lib/rate-limit"

const MAX_STR_LENGTH = 500

/**
 * Collecte first-party des pages vues.
 *
 * Protection anti-abus : limitation par IP et déduplication courte
 * (même session + même page en moins de 3 s) pour éviter les doubles envois
 * liés au rendu client. Aucune donnée sensible n'est stockée.
 */
const pageviewRateLimiter = RateLimiter.ipOnly(240, 60_000)
const recentPageviews = new Map<string, number>()
const DEDUPE_WINDOW_MS = 3_000
const DEDUPE_MAX_ENTRIES = 5_000

function pruneDedupe(now: number) {
  if (recentPageviews.size < DEDUPE_MAX_ENTRIES) return
  for (const [key, timestamp] of recentPageviews) {
    if (now - timestamp > DEDUPE_WINDOW_MS) recentPageviews.delete(key)
  }
  // Si le nettoyage n'a pas suffi (trafic extrême), on vide le plus ancien lot.
  if (recentPageviews.size >= DEDUPE_MAX_ENTRIES) {
    let removed = 0
    for (const key of recentPageviews.keys()) {
      recentPageviews.delete(key)
      if (++removed >= DEDUPE_MAX_ENTRIES / 2) break
    }
  }
}

function clean(value: unknown, max = MAX_STR_LENGTH): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim().slice(0, max)
  return trimmed.length > 0 ? trimmed : null
}

function cleanInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = parseInt(value, 10)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export async function POST(req: NextRequest) {
  try {
    if (!pageviewRateLimiter.checkRateLimit(req).allowed) {
      return new NextResponse(null, { status: 429 })
    }

    const body = (await req.json().catch(() => null)) as
      | {
          path?: string
          referrer?: string
          utmSource?: string
          utmMedium?: string
          utmCampaign?: string
          sessionId?: string
          locale?: string
          // Device & browser tracking
          userAgent?: string
          screenWidth?: number
          screenHeight?: number
          viewportWidth?: number
          viewportHeight?: number
        }
      | null
    if (!body) return new NextResponse("invalid body", { status: 400 })

    let path = clean(body.path)
    if (!path || !path.startsWith("/") || path.includes("://")) {
      return new NextResponse("invalid path", { status: 400 })
    }
    path = path.split("?")[0]
    // Ne pas journaliser les appels techniques internes
    if (path.startsWith("/api/") || path.startsWith("/_next/")) {
      return new NextResponse(null, { status: 204 })
    }

    const sessionId = clean(body.sessionId, 100) || randomUUID()
    const now = Date.now()
    const dedupeKey = `${sessionId}|${path}`
    const previous = recentPageviews.get(dedupeKey)
    if (previous && now - previous < DEDUPE_WINDOW_MS) {
      return new NextResponse(null, { status: 204 })
    }
    pruneDedupe(now)
    recentPageviews.set(dedupeKey, now)

    const referrer = clean(body.referrer)
    let referrerHost: string | null = null
    if (referrer) {
      try {
        referrerHost = new URL(referrer).host
      } catch {
        referrerHost = referrer.includes(".") && !referrer.includes(" ") ? referrer : null
      }
    }

    const locale =
      clean(body.locale, 35) ??
      clean(req.headers.get("accept-language")?.split(",")[0], 35)

    await db.insert(trafficEvent).values({
      id: randomUUID(),
      eventType: "pageview",
      path,
      referrer: referrerHost,
      utmSource: clean(body.utmSource, 100),
      utmMedium: clean(body.utmMedium, 100),
      utmCampaign: clean(body.utmCampaign, 100),
      userId: null,
      sessionId,
      metadata: locale ? { locale } : null,
      consented: true,
      // Device & browser tracking
      userAgent: clean(body.userAgent, 500) ?? clean(req.headers.get("user-agent"), 500),
      screenWidth: cleanInt(body.screenWidth),
      screenHeight: cleanInt(body.screenHeight),
      viewportWidth: cleanInt(body.viewportWidth),
      viewportHeight: cleanInt(body.viewportHeight),
    })

    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("traffic_event pageview logging failed", error)
    return new NextResponse(null, { status: 204 })
  }
}
