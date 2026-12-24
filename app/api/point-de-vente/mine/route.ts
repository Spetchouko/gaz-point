import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { pointDeVente, user } from "@/db/schema"
import { eq, count } from "drizzle-orm"
import { getProUser } from "@/lib/session"
import { hasVendorAccess } from "@/lib/vendor-access"

export async function GET(request: NextRequest) {
  try {
    const auth = await getProUser()
    if (!auth || auth.role !== "vendor") {
      return NextResponse.json(
        { error: "Accès réservé aux vendeurs" },
        { status: 401 }
      )
    }

    if (!(await hasVendorAccess(auth.user.id))) {
      return NextResponse.json(
        { error: "Accès au dashboard restreint. Abonnement ou accès promotionnel requis." },
        { status: 403 }
      )
    }

    const vendorId = auth.user.id

    const { searchParams } = new URL(request.url)
    const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10))
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("pageSize") ?? "20", 10)))
    const offset = (page - 1) * pageSize

    // Récupérer les points de vente du vendeur connecté (pagination)
    const rows = await db
      .select({
        id: pointDeVente.id,
        name: pointDeVente.name,
        district: pointDeVente.district,
        address: pointDeVente.address,
        phone: pointDeVente.phone,
        brands: pointDeVente.brands,
        formats: pointDeVente.formats,
        deliveryEnabled: pointDeVente.deliveryEnabled,
        exchangeEnabled: pointDeVente.exchangeEnabled,
        gasSaleEnabled: pointDeVente.gasSaleEnabled,
        isActive: pointDeVente.isActive,
        createdAt: pointDeVente.createdAt,
      })
      .from(pointDeVente)
      .where(eq(pointDeVente.vendorId, vendorId))
      .orderBy(pointDeVente.name)
      .limit(pageSize)
      .offset(offset)

    const totalCountResult = await db
      .select({ count: count() })
      .from(pointDeVente)
      .where(eq(pointDeVente.vendorId, vendorId))
    const totalCount = Number(totalCountResult[0]?.count ?? 0)

    return NextResponse.json({
      points: rows,
      pagination: { total: totalCount, page, pageSize, totalPages: Math.ceil(totalCount / pageSize) },
    })
  } catch (err) {
    console.error("[api/point-de-vente/mine] error:", err)
    return NextResponse.json(
      { error: "Erreur lors du chargement des points de vente" },
      { status: 500 }
    )
  }
}