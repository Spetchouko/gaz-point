import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { eq, desc, count, and, inArray, ilike, gte, lte } from "drizzle-orm";
import { reservation, pointDeVente } from "@/db/schema";

function buildReservationWhere(userId: string, params: URLSearchParams) {
  const conditions = [eq(reservation.userId, userId)];

  // Date filter
  const dateFilter = params.get("dateFilter");
  if (dateFilter && dateFilter !== "all") {
    const now = new Date();
    let startDate: Date | null = null;
    switch (dateFilter) {
      case "today":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case "week":
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "month":
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case "year":
        startDate = new Date(now.getFullYear(), 0, 1);
        break;
      default:
        startDate = null;
    }
    if (startDate) {
      conditions.push(gte(reservation.reservedAt, startDate));
    }
  }

  // Status filter
  const statusFilter = params.get("status");
  if (statusFilter && statusFilter !== "all") {
    conditions.push(eq(reservation.status, statusFilter));
  }

  // Search query filter
  const searchQuery = params.get("searchQuery")?.trim();
  if (searchQuery) {
    conditions.push(
      ilike(reservation.reservationCode, `%${searchQuery}%`)
    );
  }

  return and(...conditions);
}

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") ?? "1", 10) || 1
    );
    const pageSize = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(
          searchParams.get("pageSize") ?? searchParams.get("limit") ?? "50",
          10
        ) || 50
      )
    );

    const where = buildReservationWhere(session.user.id, searchParams);

    const totalResult = await db
      .select({ count: count() })
      .from(reservation)
      .where(where);

    const total = totalResult[0]?.count ?? 0;

    const rows = await db
      .select({
        id: reservation.id,
        reservationCode: reservation.reservationCode,
        brand: reservation.brand,
        format: reservation.format,
        quantity: reservation.quantity,
        amount: reservation.amount,
        amountType: reservation.amountType,
        status: reservation.status,
        reservedAt: reservation.reservedAt,
        collectedAt: reservation.collectedAt,
        cancelledAt: reservation.cancelledAt,
        expiresAt: reservation.expiresAt,
        pointName: pointDeVente.name,
        pointDistrict: pointDeVente.district,
      })
      .from(reservation)
      .leftJoin(pointDeVente, eq(reservation.pointId, pointDeVente.id))
      .where(where)
      .orderBy(desc(reservation.reservedAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    // Transform to match the expected interface
    const now = new Date()
    const reservations = rows.map((row) => ({
      id: row.id,
      reservationCode: row.reservationCode,
      brand: row.brand,
      format: row.format,
      quantity: row.quantity,
      amount: row.amount ?? 0,
      amountType: row.amountType ?? "reservation",
      pointName: row.pointName ?? "Point de vente",
      pointDistrict: row.pointDistrict ?? "",
      status:
        row.status === "confirmed" &&
        row.expiresAt &&
        new Date(row.expiresAt).getTime() < now.getTime()
          ? "expired"
          : row.status,
      reservedAt: row.reservedAt,
      collectedAt: row.collectedAt,
      cancelledAt: row.cancelledAt,
    }));

    return NextResponse.json({
      reservations,
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    console.error("[GET /api/historique/reservations] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la récupération de l'historique des réservations" },
      { status: 500 }
    );
  }
}

// DELETE - Supprimer l'historique des réservations (bulk ou single)
export async function DELETE(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => null)) as { ids?: string[]; all?: boolean } | null;

    if (!body) {
      return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
    }

    const whereBase = eq(reservation.userId, session.user.id);

    if (body.all === true) {
      // Supprimer tout l'historique (seulement les réservations terminées: collected, cancelled, expired)
      await db.delete(reservation).where(and(whereBase, inArray(reservation.status, ["collected", "cancelled", "expired"])));
      return NextResponse.json({ ok: true, message: "Tout l'historique des réservations terminées a été supprimé" });
    }

    if (body.ids && body.ids.length > 0) {
      // Supprimer des IDs spécifiques (seulement si terminées)
      await db
        .delete(reservation)
        .where(and(whereBase, inArray(reservation.id, body.ids), inArray(reservation.status, ["collected", "cancelled", "expired"])));
      return NextResponse.json({ ok: true, message: `${body.ids.length} réservation(s) supprimée(s)` });
    }

    return NextResponse.json({ error: "Aucun ID fourni" }, { status: 400 });
  } catch (error) {
    console.error("[DELETE /api/historique/reservations] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la suppression" },
      { status: 500 }
    );
  }
}