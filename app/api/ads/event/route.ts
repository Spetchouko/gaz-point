import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { db } from "@/db"
import { publiciteEvent } from "@/db/schema"
import { auth } from "@/lib/auth"
import {
  ATTRIBUTION_WINDOW_DAYS,
  classifySource,
  isAdEventType,
  referrerHost,
} from "@/lib/publicite-analytics"
import { newClickId, setAdAttributionCookie } from "@/lib/publicite-attribution"
import {
  isCampaignEligibleForSlot,
  isValidSlotId,
} from "@/lib/ad-delivery"
import { AD_SLOT_IDS } from "@/lib/publicite-config"

const MAX_FIELD = 300

function clean(value: unknown, max = MAX_FIELD): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim().slice(0, max)
  return trimmed.length > 0 ? trimmed : null
}

/**
 * Enregistrement d'un événement publicitaire (impression ou clic).
 *
 * - Le consentement explicite est requis (le client ne l'envoie pas sinon).
 * - Les interactions du personnel (admin / collaborateur) sont ignorées.
 * - Unicité par `eventKey` : tout doublon (retry réseau, double rendu) est ignoré.
 * - La campagne doit exister dans ad_campaign ET être éligible à la diffusion
 *   sur le slot demandé (statut, dates, emplacement). Sinon, l'événement est
 *   rejeté silencieusement (204).
 * - Au clic, un cookie d'attribution (30 j) est déposé pour relier une future
 *   conversion à la publicité.
 * - L'URL de destination n'est pas validée ici (validée côté client et à la
 *   création de la campagne), mais la redirection utilise target="_blank"
 *   rel="noopener noreferrer" pour éviter toute exécution de code hostile.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> | null = null
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    body = null
  }
  if (!body) return new NextResponse("invalid body", { status: 400 })

  const eventType = body.eventType
  if (!isAdEventType(eventType) || eventType === "conversion") {
    return new NextResponse("invalid event type", { status: 400 })
  }

  const publiciteId = clean(body.publiciteId, 100)
  const eventKey = clean(body.eventKey, MAX_FIELD)
  const slot = clean(body.slot, 100)
  if (!publiciteId || !eventKey) {
    return new NextResponse("missing fields", { status: 400 })
  }

  // Le slot doit être un identifiant GP valide s'il est fourni
  if (slot && !isValidSlotId(slot)) {
    return new NextResponse("invalid slot", { status: 400 })
  }

  if (body.consented !== true) {
    return new NextResponse("consent required", { status: 403 })
  }

  // Ne jamais compter les interactions internes d'administration.
  try {
    const session = await auth.api.getSession({ headers: req.headers })
    const role = (session?.user as { role?: string } | undefined)?.role
    if (role === "admin" || role === "collaborateur") {
      return new NextResponse(null, { status: 204 })
    }
  } catch {
    // session illisible : on considère un visiteur anonyme
  }

  // Vérifier que la campagne est éligible à la diffusion sur le slot demandé.
  // Si aucun slot n'est fourni, on accepte le premier slot de la campagne.
  let eligible = false
  try {
    if (slot) {
      eligible = await isCampaignEligibleForSlot(publiciteId, slot)
    } else {
      // Sans slot précisé, on vérifie l'éligibilité sur n'importe quel slot GP
      for (const candidateSlot of AD_SLOT_IDS) {
        if (await isCampaignEligibleForSlot(publiciteId, candidateSlot)) {
          eligible = true
          break
        }
      }
    }
  } catch (error) {
    console.error("[ads/event] eligibility check failed:", error)
    return new NextResponse(null, { status: 204 })
  }

  if (!eligible) {
    return new NextResponse(null, { status: 204 })
  }

  const referrer = clean(body.referrer, 500)
  const utmSource = clean(body.utmSource, 150)
  const utmMedium = clean(body.utmMedium, 150)
  const utmCampaign = clean(body.utmCampaign, 150)

  try {
    await db
      .insert(publiciteEvent)
      .values({
        id: randomUUID(),
        publiciteId,
        eventType,
        conversionType: null,
        slot: slot || null,
        sourceCategory: classifySource({ referrer, utmSource, utmMedium, utmCampaign }),
        referrerHost: referrerHost(referrer),
        utmSource,
        utmMedium,
        utmCampaign,
        path: clean(body.path, 300),
        visitorId: clean(body.visitorId, 100),
        sessionId: clean(body.sessionId, 100),
        attributionWindowDays: eventType === "click" ? ATTRIBUTION_WINDOW_DAYS : null,
        consented: true,
        eventKey,
      })
      .onConflictDoNothing({ target: publiciteEvent.eventKey })
  } catch (error) {
    console.error("publicite_event insert failed", error)
    return new NextResponse(null, { status: 204 })
  }

  const res = new NextResponse(null, { status: 204 })
  if (eventType === "click") {
    setAdAttributionCookie(res, {
      publiciteId,
      clickId: newClickId(),
      clickedAt: Date.now(),
    })
  }
  return res
}
