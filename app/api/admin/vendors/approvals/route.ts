import { NextResponse } from "next/server"
import { db } from "@/db"
import { user, pointDeVente, vendorPromoAccess, vendorSubscription } from "@/db/schema"
import { eq, inArray, desc, count, ilike, and, or } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"

export async function GET(req: Request) {
  try {
    const staff = await requireModuleApi("vendeurs")
    if (!staff) {
      return NextResponse.json({ error: "Accès réservé à l'administration" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const page = parseInt(searchParams.get("page") ?? "1", 10) || 1
    const pageSize = parseInt(searchParams.get("pageSize") ?? "20", 10) || 20
    const search = searchParams.get("search") ?? ""
    const status = searchParams.get("status") ?? "all"

    const conditions = [eq(user.role, "vendor")]
    if (search) {
      conditions.push(or(ilike(user.name, `%${search}%`), ilike(user.email, `%${search}%`))!)
    }
    if (status !== "all") conditions.push(eq(user.approvalStatus, status))
    const where = and(...conditions)

    // Get all vendors with their approval status
    const totalResult = await db
      .select({ count: count() })
      .from(user)
      .where(where)
      .catch(() => [{ count: 0 }])
    const total = totalResult[0]?.count ?? 0

    const vendors = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        approvalStatus: user.approvalStatus,
        approvalRequestedAt: user.approvalRequestedAt,
        approvalProcessedAt: user.approvalProcessedAt,
        rejectionReason: user.rejectionReason,
      })
      .from(user)
      .where(where)
      .orderBy(desc(user.createdAt))
      .limit(Math.max(pageSize, 1))
      .offset((page - 1) * pageSize)

    // Get points for each vendor
    const vendorIds = vendors.map((v) => v.id)
    let pointsMap: Record<string, Array<{ id: string; name: string; district: string; address: string }>> = {}
    let subscriptionMap: Record<string, {
      status: string | null
      currentPeriodEnd: string | null
      currentPeriodStart: string | null
      activationSource: string | null
      lastPaymentReference: string | null
    }> = {}

    if (vendorIds.length > 0) {
      const points = await db
        .select({
          id: pointDeVente.id,
          vendorId: pointDeVente.vendorId,
          name: pointDeVente.name,
          district: pointDeVente.district,
          address: pointDeVente.address,
        })
        .from(pointDeVente)
        .where(inArray(pointDeVente.vendorId, vendorIds))

      pointsMap = points.reduce((acc, point) => {
        if (!acc[point.vendorId!]) {
          acc[point.vendorId!] = []
        }
        acc[point.vendorId!].push({
          id: point.id,
          name: point.name,
          district: point.district,
          address: point.address,
        })
        return acc
      }, {} as Record<string, Array<{ id: string; name: string; district: string; address: string }>>)

      // Get promo access for each vendor
      const now = new Date()
      const promoAccess = await db
        .select({
          id: vendorPromoAccess.id,
          vendorId: vendorPromoAccess.vendorId,
          status: vendorPromoAccess.status,
          periodStart: vendorPromoAccess.periodStart,
          periodEnd: vendorPromoAccess.periodEnd,
          durationDays: vendorPromoAccess.durationDays,
        })
        .from(vendorPromoAccess)
        .where(inArray(vendorPromoAccess.vendorId, vendorIds))

      // Get paid subscription for each vendor
      const paidSubscriptions = await db
        .select({
          id: vendorSubscription.id,
          vendorId: vendorSubscription.vendorId,
          status: vendorSubscription.status,
          currentPeriodStart: vendorSubscription.currentPeriodStart,
          currentPeriodEnd: vendorSubscription.currentPeriodEnd,
          activationSource: vendorSubscription.activationSource,
          lastPaymentReference: vendorSubscription.lastPaymentReference,
        })
        .from(vendorSubscription)
        .where(inArray(vendorSubscription.vendorId, vendorIds))

      for (const sub of paidSubscriptions) {
        subscriptionMap[sub.vendorId!] = {
          status: sub.status,
          currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
          currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
          activationSource: sub.activationSource ?? null,
          lastPaymentReference: sub.lastPaymentReference ?? null,
        }
      }

      // Determine promo access status for each vendor
      const promoMap: Record<string, {
        status: "active" | "expired" | "revoked" | "suspended" | "none"
        periodEnd: string | null
        daysRemaining: number | null
        effectiveStatus: string
        id: string | null
      }> = {}

      for (const vId of vendorIds) {
        const vendorPromos = promoAccess.filter(p => p.vendorId === vId)
        if (vendorPromos.length === 0) {
          promoMap[vId] = { status: "none", periodEnd: null, daysRemaining: null, effectiveStatus: "none", id: null }
          continue
        }

        // Find active promo
        const activePromo = vendorPromos.find(p => {
          const end = p.periodEnd ? new Date(p.periodEnd) : null
          return p.status === "active" && end && end > now
        })

        if (activePromo) {
          const end = new Date(activePromo.periodEnd)
          const diffMs = end.getTime() - now.getTime()
          const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
          promoMap[vId] = {
            status: "active",
            periodEnd: activePromo.periodEnd.toISOString(),
            daysRemaining: daysRemaining > 0 ? daysRemaining : 0,
            effectiveStatus: "active",
            id: activePromo.id
          }
        } else {
          // Find the most recent promo
          const latestPromo = vendorPromos.reduce((latest, p) => {
            const pEnd = p.periodEnd ? new Date(p.periodEnd) : null
            const lEnd = latest.periodEnd ? new Date(latest.periodEnd) : null
            if (!pEnd) return latest
            if (!lEnd || pEnd > lEnd) return p
            return latest
          })

          const end = latestPromo.periodEnd ? new Date(latestPromo.periodEnd) : null
          const isExpired = end && end <= now
          const promoStatus = latestPromo.status as "active" | "expired" | "revoked" | "suspended" | "none"
          let effectiveStatus: "active" | "expired" | "revoked" | "suspended" | "none" = promoStatus
          if (promoStatus === "active" && isExpired) {
            effectiveStatus = "expired"
          }

          let daysRemaining: number | null = null
          if (effectiveStatus === "active" && end) {
            const diffMs = end.getTime() - now.getTime()
            daysRemaining = diffMs > 0 ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : 0
          }

          promoMap[vId] = {
            status: latestPromo.status as "active" | "expired" | "revoked" | "suspended" | "none",
            periodEnd: latestPromo.periodEnd.toISOString(),
            daysRemaining,
            effectiveStatus,
            id: latestPromo.id
          }
        }
      }

      // Build approvals with promo and subscription info
      const approvals = vendors.map((vendor) => ({
        ...vendor,
        points: pointsMap[vendor.id] || [],
        promoAccess: promoMap[vendor.id] || { status: "none", periodEnd: null, daysRemaining: null, effectiveStatus: "none", id: null },
        subscription: subscriptionMap[vendor.id] || null,
      }))

      return NextResponse.json({
        approvals,
        pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
      })
    }

    // If no vendorIds (empty list)
    const approvals = vendors.map((vendor) => ({
      ...vendor,
      points: pointsMap[vendor.id] || [],
      promoAccess: { status: "none", periodEnd: null, daysRemaining: null, effectiveStatus: "none", id: null },
      subscription: null,
    }))

    return NextResponse.json({
      approvals,
      pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    })
  } catch (err) {
    console.error("[admin/vendors/approvals] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des demandes" },
      { status: 500 }
    )
  }
}