import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { reservation, pointDeVente } from "@/db/schema"
import { eq, desc, and, inArray, count, sql } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"

export async function GET(req: NextRequest) {
  try {
    const auth = await getProUser()
    if (!auth) {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 401 })
    }
    const { user, role } = auth
    if (role !== "vendor") {
      return NextResponse.json({ error: "Accès réservé aux vendeurs" }, { status: 403 })
    }

    if (!(await hasVendorAccess(user.id))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(req.url)
    const page = parseInt(searchParams.get("page") ?? "1", 10) || 1
    const pageSize = parseInt(searchParams.get("pageSize") ?? "10", 10) || 10
    const section = searchParams.get("section") // "unverified" | "verified" | "all"

    // Get vendor's points
    const points = await db
      .select({ id: pointDeVente.id })
      .from(pointDeVente)
      .where(eq(pointDeVente.vendorId, user.id))

    const pointIds = points.map((p) => p.id)
    if (pointIds.length === 0) {
      return NextResponse.json({
        reservations: [],
        pagination: { total: 0, page, pageSize, totalPages: 0 },
      })
    }

    const conditions = [
      eq(reservation.vendorId, user.id),
      inArray(reservation.pointId, pointIds),
    ]

    // Filter by section based on is_verified (source of truth)
    if (section === "unverified") {
      conditions.push(eq(reservation.isVerified, false))
    } else if (section === "verified") {
      conditions.push(eq(reservation.isVerified, true))
    }

    const totalResult = await db
      .select({ count: count() })
      .from(reservation)
      .where(and(...conditions))

    const total = Number(totalResult[0]?.count ?? 0)

    // Sélection légère : seules les colonnes nécessaires pour l'affichage en liste.
    // Les détails complets sont chargés à la demande via GET /api/reservation/[id].
    const reservations = await db
      .select({
        id: reservation.id,
        reservationCode: reservation.reservationCode,
        status: reservation.status,
        isVerified: reservation.isVerified,
        reservedAt: reservation.reservedAt,
        verifiedAt: reservation.verifiedAt,
      })
      .from(reservation)
      .where(and(...conditions))
      .limit(Math.max(pageSize, 1))
      .offset((page - 1) * pageSize)
      .orderBy(desc(reservation.reservedAt))

    return NextResponse.json({
      reservations,
      pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    })
  } catch (err) {
    console.error("[reservation/vendor-paginated] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des réservations" },
      { status: 500 }
    )
  }
}
