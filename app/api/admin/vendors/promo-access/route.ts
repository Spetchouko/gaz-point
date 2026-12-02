import { NextResponse } from "next/server"
import { db } from "@/db"
import { vendorPromoAccess, user } from "@/db/schema"
import { eq, and, desc } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { randomUUID } from "node:crypto"

export async function GET() {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }
    const { user: currentUser, role } = auth
    if (role !== "admin") {
      return NextResponse.json({ error: "Accès réservé aux administrateurs" }, { status: 403 })
    }

    // Fetch all promo access with vendor and admin details
    const promoAccess = await db
      .select({
        id: vendorPromoAccess.id,
        vendorId: vendorPromoAccess.vendorId,
        vendorName: user.name,
        vendorEmail: user.email,
        grantedBy: vendorPromoAccess.grantedBy,
        revokedBy: vendorPromoAccess.revokedBy,
        status: vendorPromoAccess.status,
        periodStart: vendorPromoAccess.periodStart,
        periodEnd: vendorPromoAccess.periodEnd,
        durationDays: vendorPromoAccess.durationDays,
        reason: vendorPromoAccess.reason,
        createdAt: vendorPromoAccess.createdAt,
        updatedAt: vendorPromoAccess.updatedAt,
        revokedAt: vendorPromoAccess.revokedAt,
      })
      .from(vendorPromoAccess)
      .innerJoin(user, eq(vendorPromoAccess.vendorId, user.id))
      .orderBy(desc(vendorPromoAccess.createdAt))

    // Enrich with grantedBy and revokedBy admin names
    const adminIds = new Set<string>()
    promoAccess.forEach((p) => {
      if (p.grantedBy) adminIds.add(p.grantedBy)
      if (p.revokedBy) adminIds.add(p.revokedBy)
    })

    const admins = await db
      .select({ id: user.id, name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, Array.from(adminIds)[0] || "")) // Will be filtered below

    const adminMap = new Map(admins.map((a) => [a.id, a]))

    const enriched = promoAccess.map((p) => ({
      ...p,
      grantedByAdmin: p.grantedBy ? adminMap.get(p.grantedBy) ?? null : null,
      revokedByAdmin: p.revokedBy ? adminMap.get(p.revokedBy) ?? null : null,
      isExpired: new Date(p.periodEnd) <= new Date(),
      daysRemaining: Math.ceil((new Date(p.periodEnd).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)),
    }))

    return NextResponse.json({ promoAccess: enriched })
  } catch (err) {
    console.error("[admin/vendors/promo-access] error:", err)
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

    const body = await req.json()
    const { vendorId, durationDays = 30, periodStart, reason } = body

    if (!vendorId) {
      return NextResponse.json({ error: "ID vendeur requis" }, { status: 400 })
    }

    // Verify vendor exists and is a vendor
    const [vendor] = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(eq(user.id, vendorId))
      .limit(1)

    if (!vendor) {
      return NextResponse.json({ error: "Vendeur introuvable" }, { status: 404 })
    }
    if (vendor.role !== "vendor") {
      return NextResponse.json({ error: "L'utilisateur n'est pas un vendeur" }, { status: 400 })
    }

    // Check for existing active promo access
    const [existing] = await db
      .select()
      .from(vendorPromoAccess)
      .where(
        and(
          eq(vendorPromoAccess.vendorId, vendorId),
          eq(vendorPromoAccess.status, "active")
        )
      )
      .limit(1)

    if (existing) {
      return NextResponse.json(
        { error: "Ce vendeur a déjà un accès promotionnel actif" },
        { status: 409 }
      )
    }

    const startDate = periodStart ? new Date(periodStart) : new Date()
    const endDate = new Date(startDate.getTime() + durationDays * 24 * 60 * 60 * 1000)
    const now = new Date()

    const [newPromo] = await db
      .insert(vendorPromoAccess)
      .values({
        id: randomUUID(),
        vendorId,
        grantedBy: currentUser.id,
        status: "active",
        periodStart: startDate,
        periodEnd: endDate,
        durationDays,
        reason: reason ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .returning()

    return NextResponse.json({ promoAccess: newPromo }, { status: 201 })
  } catch (err) {
    console.error("[admin/vendors/promo-access POST] error:", err)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  }
}