import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"
import { db } from "@/db"
import { trafficEvent } from "@/db/schema"
import { RateLimiter } from "@/lib/rate-limit"

const MAX_STR_LENGTH = 500

/**
 * Collecte first-party des événements métier (recherche, réservation,
 * inscription, connexion…). Aucune donnée sensible n'est acceptée : les
 * métadonnées sont limitées à des identifiants techniques et compteurs.
 */
const analyticsRateLimiter = RateLimiter.ipOnly(240, 60_000)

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

/** Les clés de métadonnées autorisées : jamais de mot de passe, OTP ou email. */
const ALLOWED_METADATA_KEYS = new Set([
  "resultCount",
  "brand",
  "format",
  "zone",
  "lat",
  "lng",
  "source",
  "role",
  "city",
  "locale",
])

function sanitizeMetadata(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const output: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!ALLOWED_METADATA_KEYS.has(key)) continue
    if (typeof entry === "string") {
      output[key] = entry.slice(0, 120)
    } else if (typeof entry === "number" && Number.isFinite(entry)) {
      output[key] = entry
    } else if (typeof entry === "boolean") {
      output[key] = entry
    }
  }
  return Object.keys(output).length > 0 ? output : null
}

// Types d'événements autorisés (first-party analytics, aucune donnée sensible)
const ALLOWED_EVENT_TYPES = new Set([
  "page_view",
  "pageview",
  "session_start",
  "search_performed",
  "search_results_viewed",
  "availability_viewed",
  "reservation_clicked",
  "signup_started",
  "signup_completed",
  "signin",
  "email_verified",
  "seller_signup_completed",
  "sales_point_created",
  "availability_published",
])

export async function POST(req: NextRequest) {
  try {
    if (!analyticsRateLimiter.checkRateLimit(req).allowed) {
      return new NextResponse(null, { status: 429 })
    }

    const body = (await req.json().catch(() => null)) as
      | {
          eventType?: string
          path?: string
          referrer?: string
          utmSource?: string
          utmMedium?: string
          utmCampaign?: string
          userId?: string
          sessionId?: string
          consented?: boolean
          locale?: string
          userAgent?: string
          screenWidth?: number
          screenHeight?: number
          viewportWidth?: number
          viewportHeight?: number
          metadata?: Record<string, unknown>
        }
      | null
    if (!body) return new NextResponse("invalid body", { status: 400 })

    const eventType = clean(body.eventType, 100)
    if (!eventType || !ALLOWED_EVENT_TYPES.has(eventType)) {
      return new NextResponse("invalid or disallowed event type", { status: 400 })
    }

    let path = clean(body.path)
    if (path && (!path.startsWith("/") || path.includes("://"))) {
      return new NextResponse("invalid path", { status: 400 })
    }
    if (path) path = path.split("?")[0]
    // Ne pas journaliser les appels techniques internes
    if (path?.startsWith("/api/") || path?.startsWith("/_next/")) {
      return new NextResponse(null, { status: 204 })
    }

    const sessionId = clean(body.sessionId, 100) || randomUUID()

    // Ne jamais stocker d'ID utilisateur si ce n'est pas une chaîne valide
    // (le userId doit provenir du contexte serveur, jamais du body client —
    // voir ligne 125 : userId est désormais systématiquement null).
    const userId = null

    const locale =
      clean(body.locale, 35) ??
      clean(req.headers.get("accept-language")?.split(",")[0], 35)
    const sanitized = sanitizeMetadata(body.metadata)
    const metadata = sanitized
      ? { ...sanitized, ...(locale ? { locale } : {}) }
      : locale
        ? { locale }
        : null

    await db.insert(trafficEvent).values({
      id: randomUUID(),
      eventType,
      path: path ?? null,
      referrer: clean(body.referrer),
      utmSource: clean(body.utmSource, 100),
      utmMedium: clean(body.utmMedium, 100),
      utmCampaign: clean(body.utmCampaign, 100),
      userId,
      sessionId,
      consented: body.consented !== false,
      metadata,
      userAgent:
        clean(body.userAgent, 500) ?? clean(req.headers.get("user-agent"), 500),
      screenWidth: cleanInt(body.screenWidth),
      screenHeight: cleanInt(body.screenHeight),
      viewportWidth: cleanInt(body.viewportWidth),
      viewportHeight: cleanInt(body.viewportHeight),
    })

    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("analytics event logging failed", error)
    return new NextResponse(null, { status: 204 })
  }
}
