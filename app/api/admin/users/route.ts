import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import { user } from "@/db/schema"
import { eq, count, desc, ilike, or, and, sql } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"

export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("utilisateurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const page = parseInt(searchParams.get("page") ?? "1", 10) || 1
    const pageSize = parseInt(searchParams.get("pageSize") ?? "20", 10) || 20
    const search = searchParams.get("search") ?? ""
    const role = searchParams.get("role") ?? ""
    const status = searchParams.get("status") ?? ""

    const conditions = []

    if (search) {
      conditions.push(
        or(
          ilike(user.name, `%${search}%`),
          ilike(user.email, `%${search}%`)
        )
      )
    }
    if (role) {
      conditions.push(eq(user.role, role))
    }
    if (status === "active") {
      conditions.push(eq(user.isActive, true))
    } else if (status === "inactive") {
      conditions.push(eq(user.isActive, false))
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    // Une seule requête pour le total filtré
    const [totalResult] = await db
      .select({ count: count() })
      .from(user)
      .where(whereClause)

    const total = Number(totalResult?.count ?? 0)

    // Une seule requête groupée pour toutes les statistiques globales (tous les utilisateurs, sans filtre)
    const [statsRow] = await db
      .select({
        total: sql<number>`count(*)::int`,
        clients: sql<number>`count(*) filter (where ${user.role} = 'client')::int`,
        vendors: sql<number>`count(*) filter (where ${user.role} = 'vendor')::int`,
        admins: sql<number>`count(*) filter (where ${user.role} = 'admin')::int`,
        collaborateurs: sql<number>`count(*) filter (where ${user.role} = 'collaborateur')::int`,
      })
      .from(user)

    const stats = {
      total: Number(statsRow?.total ?? 0),
      clients: Number(statsRow?.clients ?? 0),
      vendors: Number(statsRow?.vendors ?? 0),
      admins: Number(statsRow?.admins ?? 0),
      collaborateurs: Number(statsRow?.collaborateurs ?? 0),
    }

    const users = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phoneNumber: user.phoneNumber,
        isActive: user.isActive,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        approvalStatus: user.approvalStatus,
      })
      .from(user)
      .where(whereClause)
      .orderBy(desc(user.createdAt))
      .limit(Math.max(pageSize, 1))
      .offset((page - 1) * pageSize)

    return NextResponse.json({
      users,
      stats,
      pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    })
  } catch (err) {
    console.error("[admin/users] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des utilisateurs" },
      { status: 500 }
    )
  }
}
