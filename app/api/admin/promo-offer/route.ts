import { NextResponse } from "next/server"
import { db } from "@/db"
import { vendorPromoOffer, user } from "@/db/schema"
import { eq, desc } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import {
  getActivePromoOffer,
  listPromoOffers,
  upsertPromoOffer,
  togglePromoOffer,
  countOfferBeneficiaries,
  listOfferBeneficiaries,
} from "@/lib/promo-offer"
import { z } from "zod"

const upsertPromoOfferSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(200),
  isActive: z.boolean(),
  startAt: z.string().datetime(), // ISO UTC
  durationDays: z.number().int().min(1).max(365),
})

const toggleSchema = z.object({
  offerId: z.string(),
  isActive: z.boolean(),
})

export async function GET(req: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Accès réservé aux administrateurs" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const activeOnly = searchParams.get("activeOnly") === "true"

    const offers = await listPromoOffers()
    const filtered = activeOnly ? offers.filter((o) => o.isActive) : offers

    // Enrichir chaque offre avec le nombre de bénéficiaires et l'état actif actuel
    const enriched = await Promise.all(
      filtered.map(async (o) => {
        const now = new Date()
        const isCurrentlyActive =
          o.isActive && new Date(o.startAt) <= now && new Date(o.endAt) > now
        const beneficiaries = await countOfferBeneficiaries(o.id)
        return { ...o, isCurrentlyActive, beneficiaries }
      })
    )

    // Offre globale active courante (pour l'affichage résumé admin)
    const currentOffer = await getActivePromoOffer(new Date())

    return NextResponse.json({
      offers: enriched,
      currentOffer: currentOffer
        ? {
            id: currentOffer.id,
            title: currentOffer.title,
            isActive: currentOffer.isActive,
            startAt: currentOffer.startAt.toISOString(),
            endAt: currentOffer.endAt.toISOString(),
            durationDays: currentOffer.durationDays,
          }
        : null,
    })
  } catch (err) {
    console.error("[admin/promo-offer GET] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Accès réservé aux administrateurs" }, { status: 403 })
    }

    const body = await req.json().catch(() => null)
    const parsed = upsertPromoOfferSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 })
    }

    const { id, title, isActive, startAt, durationDays } = parsed.data
    const startDate = new Date(startAt)

    // Validation : ne pas programmer une date de début dans le passé
    const now = new Date()
    if (startDate <= now) {
      return NextResponse.json(
        { error: "La date de début doit être dans le futur" },
        { status: 400 }
      )
    }

    const { offer, created } = await upsertPromoOffer({
      id,
      title,
      isActive,
      startAt: startDate,
      durationDays,
      createdBy: currentUser.id,
    })

    return NextResponse.json(
      {
        offer: {
          id: offer.id,
          title: offer.title,
          isActive: offer.isActive,
          startAt: offer.startAt.toISOString(),
          endAt: offer.endAt.toISOString(),
          durationDays: offer.durationDays,
        },
        created,
        message: created
          ? "Offre promotionnelle globale créée"
          : "Offre promotionnelle globale mise à jour",
      },
      { status: created ? 201 : 200 }
    )
  } catch (err) {
    console.error("[admin/promo-offer POST] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Accès réservé aux administrateurs" }, { status: 403 })
    }

    const body = await req.json().catch(() => null)
    const parsed = toggleSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 })
    }

    const { offerId, isActive } = parsed.data
    const ok = await togglePromoOffer(offerId, isActive)
    if (!ok) {
      return NextResponse.json({ error: "Offre introuvable" }, { status: 404 })
    }

    return NextResponse.json({
      message: isActive ? "Offre activée" : "Offre désactivée",
      isActive,
    })
  } catch (err) {
    console.error("[admin/promo-offer PATCH] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}
