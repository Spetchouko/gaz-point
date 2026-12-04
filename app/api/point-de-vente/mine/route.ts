import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { pointDeVente, user } from "@/db/schema"
import { eq } from "drizzle-orm"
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

    // Récupérer tous les points de vente du vendeur connecté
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

    return NextResponse.json({ points: rows })
  } catch (err) {
    console.error("[api/point-de-vente/mine] error:", err)
    return NextResponse.json(
      { error: "Erreur lors du chargement des points de vente" },
      { status: 500 }
    )
  }
}