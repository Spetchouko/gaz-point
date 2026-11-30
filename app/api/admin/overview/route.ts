import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import {
  user,
  reservation,
  pointDeVente,
  disponibilite,
  trafficEvent,
} from "@/db/schema"
import { and, desc, eq, gte, lt, sql } from "drizzle-orm"
import { requireModuleApi } from "@/lib/session"
import { cacheTags, serverCache } from "@/lib/server-cache"

function startOfDayLocal(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}
function endOfDayLocal(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
}

export async function GET(req: NextRequest) {
  try {
    const staff = await requireModuleApi("statistiques")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const fromRaw = searchParams.get("from")
    const toRaw = searchParams.get("to")

    const now = new Date()
    let rangeFrom: Date, rangeTo: Date
    if (fromRaw && toRaw) {
      rangeFrom = startOfDayLocal(new Date(fromRaw))
      rangeTo = endOfDayLocal(new Date(toRaw))
    } else {
      rangeFrom = new Date(now.getFullYear(), now.getMonth(), 1)
      rangeTo = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
    }

    // La clé inclut la plage résolue : deux périodes différentes ne peuvent
    // pas partager le même résultat.
    const cacheKey = `admin:overview:${rangeFrom.toISOString()}:${rangeTo.toISOString()}`
    const cached = serverCache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json({ ...cached, cached: true })
    }

    const whereUsers = and(gte(user.createdAt, rangeFrom), lt(user.createdAt, rangeTo))
    const whereReservations = and(
      gte(reservation.reservedAt, rangeFrom),
      lt(reservation.reservedAt, rangeTo)
    )
    const wherePoints = and(
      gte(pointDeVente.createdAt, rangeFrom),
      lt(pointDeVente.createdAt, rangeTo)
    )
    const whereDispos = and(
      gte(disponibilite.createdAt, rangeFrom),
      lt(disponibilite.createdAt, rangeTo)
    )

    // Un seul passage par table avec COUNT(*) FILTER au lieu de 21 COUNT
    // séparés : 4 allers-retours Neon au lieu de 21, exécutés en parallèle
    // avec les agrégations de graphiques et de revenu.
    const [
      [usersRow],
      [pointsRow],
      [disposRow],
      [reservationsRow],
      uniqueVisitorsResult,
      confirmedRevenueResult,
      reservationsByDayRows,
      usersByDayRows,
    ] = await Promise.all([
      db
        .select({
          total: sql<number>`count(*)::int`,
          clients: sql<number>`count(*) filter (where ${user.role} = 'client')::int`,
          vendors: sql<number>`count(*) filter (where ${user.role} = 'vendor')::int`,
          admins: sql<number>`count(*) filter (where ${user.role} = 'admin')::int`,
          collaborateurs: sql<number>`count(*) filter (where ${user.role} = 'collaborateur')::int`,
          active: sql<number>`count(*) filter (where ${user.isActive} = true)::int`,
          newUsersPeriod: sql<number>`count(*) filter (where ${whereUsers})::int`,
          newVendorsPeriod: sql<number>`count(*) filter (where ${user.role} = 'vendor' and ${whereUsers})::int`,
          newCollaborateursPeriod: sql<number>`count(*) filter (where ${user.role} = 'collaborateur' and ${whereUsers})::int`,
        })
        .from(user),
      db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where ${pointDeVente.isActive} = true)::int`,
          createdPeriod: sql<number>`count(*) filter (where ${wherePoints})::int`,
        })
        .from(pointDeVente),
      db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where ${disponibilite.status} = 'disponible')::int`,
          publishedPeriod: sql<number>`count(*) filter (where ${whereDispos})::int`,
        })
        .from(disponibilite),
      db
        .select({
          total: sql<number>`count(*)::int`,
          pending: sql<number>`count(*) filter (where ${reservation.status} = 'pending')::int`,
          confirmed: sql<number>`count(*) filter (where ${reservation.status} = 'confirmed')::int`,
          collected: sql<number>`count(*) filter (where ${reservation.status} = 'collected')::int`,
          cancelled: sql<number>`count(*) filter (where ${reservation.status} = 'cancelled')::int`,
          month: sql<number>`count(*) filter (where ${whereReservations})::int`,
        })
        .from(reservation),
      db
        .select({
          count: sql<number>`COUNT(DISTINCT COALESCE(${trafficEvent.sessionId}, ${trafficEvent.userId}))`,
        })
        .from(trafficEvent)
        .where(eq(trafficEvent.eventType, "signin")),
      db
        .select({
          total: sql<number>`COALESCE(SUM(${reservation.amount}), 0)`,
        })
        .from(reservation)
        .where(sql`${reservation.status} IN ('confirmed', 'collected')`),
      db
        .select({ day: sql`DATE(${reservation.reservedAt})`, count: sql<number>`count(*)::int` })
        .from(reservation)
        .where(whereReservations)
        .groupBy(sql`DATE(${reservation.reservedAt})`)
        .orderBy(desc(sql`DATE(${reservation.reservedAt})`)),
      db
        .select({ day: sql`DATE(${user.createdAt})`, count: sql<number>`count(*)::int` })
        .from(user)
        .where(whereUsers)
        .groupBy(sql`DATE(${user.createdAt})`)
        .orderBy(desc(sql`DATE(${user.createdAt})`)),
    ])

    const response = {
      users: {
        total: Number(usersRow?.total ?? 0),
        clients: Number(usersRow?.clients ?? 0),
        vendors: Number(usersRow?.vendors ?? 0),
        admins: Number(usersRow?.admins ?? 0),
        collaborateurs: Number(usersRow?.collaborateurs ?? 0),
        active: Number(usersRow?.active ?? 0),
        newUsersPeriod: Number(usersRow?.newUsersPeriod ?? 0),
        newVendorsPeriod: Number(usersRow?.newVendorsPeriod ?? 0),
        newCollaborateursPeriod: Number(usersRow?.newCollaborateursPeriod ?? 0),
      },
      points: {
        total: Number(pointsRow?.total ?? 0),
        active: Number(pointsRow?.active ?? 0),
        createdPeriod: Number(pointsRow?.createdPeriod ?? 0),
      },
      disponibilites: {
        total: Number(disposRow?.total ?? 0),
        active: Number(disposRow?.active ?? 0),
        publishedPeriod: Number(disposRow?.publishedPeriod ?? 0),
      },
      reservations: {
        total: Number(reservationsRow?.total ?? 0),
        pending: Number(reservationsRow?.pending ?? 0),
        confirmed: Number(reservationsRow?.confirmed ?? 0),
        collected: Number(reservationsRow?.collected ?? 0),
        cancelled: Number(reservationsRow?.cancelled ?? 0),
        month: Number(reservationsRow?.month ?? 0),
      },
      visitors: {
        unique: Number(uniqueVisitorsResult[0]?.count ?? 0),
      },
      revenue: {
        confirmed: Number(confirmedRevenueResult[0]?.total ?? 0),
      },
      period: {
        from: rangeFrom.toISOString(),
        to: rangeTo.toISOString(),
      },
      charts: {
        reservationsByDay: reservationsByDayRows.map((r) => ({
          date: String(r.day),
          count: Number(r.count),
        })),
        usersByDay: usersByDayRows.map((r) => ({
          date: String(r.day),
          count: Number(r.count),
        })),
      },
    }

    // Statistiques globales : 30 secondes de cache suffisent, avec un tag
    // invalidé après les mutations métier principales.
    serverCache.set(cacheKey, response, { ttlMs: 30_000, tags: [cacheTags.admin] })

    return NextResponse.json(response)
  } catch (error) {
    console.error("[admin/overview] error:", error)
    return NextResponse.json(
      { error: "Erreur lors de la récupération des statistiques" },
      { status: 500 }
    )
  }
}
