import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  user,
  trafficEvent,
  pointDeVente,
  disponibilite,
  pointDeVenteTarif,
  pointDeVenteBouteille,
  pointDeVenteRating,
  reservation,
  avis,
} from "@/db/schema";
import { and, eq, inArray, count } from "drizzle-orm";
import { getCurrentUser } from "@/lib/session";
import { auth } from "@/lib/auth";

/**
 * DELETE /api/user/account
 * Supprime le compte de l'utilisateur authentifié.
 *
 * Autorisé pour : client, vendor, admin.
 *
 * Règles :
 * - L'utilisateur ne peut supprimer que son propre compte (ID de session).
 * - Confirmation par nom requis pour tous les rôles (comparaison trim + toLowerCase).
 * - Pour les vendeurs : tous leurs points de vente et données associées sont
 *   supprimés avant le compte (les dépôts utilisent onDelete: "set null" sur
 *   vendorId, ils doivent donc être supprimés explicitement).
 * - Les réservations terminées, annulées ou expirées sont conservées pour
 *   la traçabilité (conformément aux règles métier existantes).
 * - Les sessions Better Auth sont révoquées après suppression.
 */
export async function DELETE(req: NextRequest) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const allowedRoles = ["client", "vendor", "admin"];
  if (!allowedRoles.includes(currentUser.role ?? "client")) {
    return NextResponse.json(
      { error: "Cette fonctionnalité n'est pas autorisée pour votre rôle." },
      { status: 403 }
    );
  }

  try {
    // Lecture du corps pour la confirmation par nom (requis pour tous les rôles).
    const body = (await req.json().catch(() => ({}))) as { name?: string };
    const nameToConfirm = body?.name?.trim();

    if (!nameToConfirm) {
      return NextResponse.json(
        { error: "Veuillez saisir votre nom complet pour confirmer." },
        { status: 400 }
      );
    }

    // Récupérer l'utilisateur depuis la base pour vérifier l'identité et le nom.
    // L'identité provient de la session authentifiée, jamais d'un identifiant
    // fourni librement par le navigateur.
    const dbUser = await db
      .select({ id: user.id, name: user.name, role: user.role })
      .from(user)
      .where(eq(user.id, currentUser.id))
      .limit(1);

    if (dbUser.length === 0) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    const recordedUser = dbUser[0];

    // Empêcher de supprimer le compte d'un autre utilisateur :
    // l'ID provient de la session authentifiée.
    if (recordedUser.id !== currentUser.id) {
      return NextResponse.json(
        { error: "Vous ne pouvez supprimer que votre propre compte." },
        { status: 403 }
      );
    }

    // Vérifier que le nom saisi correspond exactement au nom enregistré
    // côté serveur (insensible à la casse et aux espaces).
    if (
      nameToConfirm.toLowerCase() !==
      (recordedUser.name ?? "").trim().toLowerCase()
    ) {
      return NextResponse.json(
        {
          error:
            "Le nom saisi ne correspond pas au nom enregistré sur votre compte. Vérifiez l'orthographe et réessayez.",
        },
        { status: 400 }
      );
    }

    // --- Pour les vendeurs : supprimer leurs points de vente et données associées ---
    if (recordedUser.role === "vendor") {
      const vendorDepots = await db
        .select({ id: pointDeVente.id, name: pointDeVente.name })
        .from(pointDeVente)
        .where(eq(pointDeVente.vendorId, recordedUser.id));

      for (const depot of vendorDepots) {
        const depotId = depot.id;

        // Vérifier les réservations en cours qui bloquent la suppression.
        const activeReservations = await db
          .select({ count: count() })
          .from(reservation)
          .where(
            and(
              eq(reservation.pointId, depotId),
              inArray(reservation.status, ["confirmed", "pending"])
            )
          );

        const activeReservationCount = Number(
          activeReservations[0]?.count ?? 0
        );
        if (activeReservationCount > 0) {
          return NextResponse.json(
            {
              error:
                "Impossible de supprimer votre compte : le point de vente « " +
                depot.name +
                " » possède des réservations en cours.",
              hasActiveReservations: true,
              depotId,
            },
            { status: 409 }
          );
        }

        // Supprimer les données associées au dépôt (dans l'ordre des FK).
        await db.delete(disponibilite).where(eq(disponibilite.pointId, depotId));
        await db
          .delete(pointDeVenteTarif)
          .where(eq(pointDeVenteTarif.pointDeVenteId, depotId));
        await db
          .delete(pointDeVenteBouteille)
          .where(eq(pointDeVenteBouteille.pointDeVenteId, depotId));
        await db.delete(pointDeVenteRating).where(eq(pointDeVenteRating.pointId, depotId));

        // Avis liés aux réservations de ce dépôt.
        const avisIds = await db
          .select({ id: avis.id })
          .from(avis)
          .innerJoin(reservation, eq(avis.reservationId, reservation.id))
          .where(eq(reservation.pointId, depotId));
        if (avisIds.length > 0) {
          await db.delete(avis).where(
            inArray(avis.id, avisIds.map((a) => a.id))
          );
        }

        // Réservations liées à ce dépôt.
        await db.delete(reservation).where(eq(reservation.pointId, depotId));

        // Supprimer le dépôt lui-même.
        await db.delete(pointDeVente).where(eq(pointDeVente.id, depotId));
      }
    }

    // L'historique de recherche / navigation est lié au compte.
    await db
      .delete(trafficEvent)
      .where(
        and(
          eq(trafficEvent.userId, recordedUser.id),
          inArray(trafficEvent.eventType, [
            "search",
            "search_performed",
            "pageview",
            "page_view",
          ])
        )
      );

    // Suppression du compte utilisateur.
    await db.delete(user).where(eq(user.id, recordedUser.id));

    // Révoquer les sessions et accès associés côté Better Auth.
    // Cette opération est en "best effort" : si elle échoue, le compte est
    // déjà supprimé en base et l'utilisateur ne peut plus se connecter.
    try {
      await auth.api.signOut({ headers: req.headers });
    } catch {
      // ignore — la suppression en base a déjà réussi
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[DELETE /api/user/account] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la suppression du compte" },
      { status: 500 }
    );
  }
}