import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { eq, desc, and, inArray, count, ilike, gte, lte, sql } from "drizzle-orm";
import { trafficEvent } from "@/db/schema";

interface SearchMetadata {
  brand?: string;
  format?: string;
  zone?: string;
  resultsCount?: number;
  [key: string]: unknown;
}

function buildSearchWhere(userId: string, params: URLSearchParams) {
  const conditions = [
    eq(trafficEvent.userId, userId),
    inArray(trafficEvent.eventType, ["search_performed", "search"]),
  ];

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
      conditions.push(gte(trafficEvent.createdAt, startDate));
    }
  }

  // Search query filter (search in metadata)
  const searchQuery = params.get("searchQuery")?.trim();
  if (searchQuery) {
    // Note: metadata is JSONB, we search in the text representation
    // For better performance, we could add a GIN index on metadata
    conditions.push(
      ilike(sql`${trafficEvent.metadata}::text`, `%${searchQuery}%`)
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

    const where = buildSearchWhere(session.user.id, searchParams);

    const totalResult = await db
      .select({ count: count() })
      .from(trafficEvent)
      .where(where);

    const total = totalResult[0]?.count ?? 0;

    const rows = await db
      .select({
        id: trafficEvent.id,
        eventType: trafficEvent.eventType,
        path: trafficEvent.path,
        referrer: trafficEvent.referrer,
        metadata: trafficEvent.metadata,
        createdAt: trafficEvent.createdAt,
      })
      .from(trafficEvent)
      .where(where)
      .orderBy(desc(trafficEvent.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const searches = rows.map((row) => {
      let rawMetadata: unknown = row.metadata;
      if (typeof rawMetadata === "string") {
        try {
          rawMetadata = JSON.parse(rawMetadata);
        } catch {
          rawMetadata = null;
        }
      }

      const metadata =
        rawMetadata && typeof rawMetadata === "object"
          ? (rawMetadata as SearchMetadata)
          : null;

      return {
        id: row.id,
        brand: metadata?.brand ?? null,
        format: metadata?.format ?? null,
        zone: metadata?.zone ?? null,
        resultsCount: metadata?.resultsCount ?? 0,
        isGeneralSearch: metadata?.isGeneralSearch ?? false,
        searchedAt: row.createdAt,
      };
    });

    return NextResponse.json({
      searches,
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    console.error("[GET /api/historique/searches] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la récupération de l'historique des recherches" },
      { status: 500 }
    );
  }
}

// DELETE - Supprimer l'historique des recherches (bulk ou single)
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

    const whereBase = and(
      eq(trafficEvent.userId, session.user.id),
      inArray(trafficEvent.eventType, ["search_performed", "search"])
    );

    if (body.all === true) {
      // Supprimer tout l'historique
      await db.delete(trafficEvent).where(whereBase);
      return NextResponse.json({ ok: true, message: "Tout l'historique des recherches a été supprimé" });
    }

    if (body.ids && body.ids.length > 0) {
      // Supprimer des IDs spécifiques
      await db
        .delete(trafficEvent)
        .where(and(whereBase, inArray(trafficEvent.id, body.ids)));
      return NextResponse.json({ ok: true, message: `${body.ids.length} recherche(s) supprimée(s)` });
    }

    return NextResponse.json({ error: "Aucun ID fourni" }, { status: 400 });
  } catch (error) {
    console.error("[DELETE /api/historique/searches] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la suppression" },
      { status: 500 }
    );
  }
}