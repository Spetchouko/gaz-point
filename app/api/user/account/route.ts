import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { user, trafficEvent } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";

export async function DELETE(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session?.user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  // Cette fonctionnalité de suppression définitive est exclusivement réservée
  // aux comptes clients. Un vendeur, administrateur ou collaborateur ne peut
  // pas supprimer son propre compte via cette route.
  if (session.user.role !== "client") {
    return NextResponse.json(
      { error: "Cette fonctionnalité est réservée aux comptes clients." },
      { status: 403 }
    );
  }

  try {
    // Lecture du corps uniquement si le client confirme par son nom.
    let nameToConfirm: string | undefined;
    if (session.user.role === "client") {
      const body = (await req.json().catch(() => ({}))) as { name?: string };
      nameToConfirm = body?.name?.trim();

      if (!nameToConfirm) {
        return NextResponse.json(
          { error: "Veuillez saisir votre nom complet pour confirmer." },
          { status: 400 }
        );
      }
    }

    // Récupérer l'utilisateur depuis la base pour vérifier l'identité et le nom.
    // L'identité provient de la session authentifiée, jamais d'un identifiant
    // fourni librement par le navigateur.
    const dbUser = await db
      .select({ id: user.id, name: user.name, role: user.role })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1);

    if (dbUser.length === 0) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    const recordedUser = dbUser[0];

    // Empêcher un client de supprimer le compte d'un autre utilisateur :
    // l'ID utilisé provient de la session, cohérent avec l'utilisateur connecté.
    if (recordedUser.id !== session.user.id) {
      return NextResponse.json(
        { error: "Vous ne pouvez supprimer que votre propre compte." },
        { status: 403 }
      );
    }

    // Vérifier que le nom saisi correspond exactement au nom enregistré
    // côté serveur (insensible à la casse et aux espaces).
    if (nameToConfirm) {
      if (
        nameToConfirm.toLowerCase() !== recordedUser.name.trim().toLowerCase()
      ) {
        return NextResponse.json(
          {
            error:
              "Le nom saisi ne correspond pas au nom enregistré sur votre compte. Vérifiez l'orthographe et réessayez.",
          },
          { status: 400 }
        );
      }
    }

    // L'historique de recherche / navigation est lié au compte. Il doit être
    // supprimé explicitement avant la suppression du compte utilisateur.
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

    // Suppression du compte utilisateur. Les relations en cascade (sessions,
    // comptes, réservations, avis, notifications, préférences, onboarding,
    // etc.) sont gérées par les contraintes onDelete de la base de données.
    await db.delete(user).where(eq(user.id, recordedUser.id));

    // Révoquer les sessions et accès associés côté Better Auth.
    await auth.api.signOut({ headers: req.headers });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[DELETE /api/user/account] Error:", error);
    return NextResponse.json(
      { error: "Erreur lors de la suppression du compte" },
      { status: 500 }
    );
  }
}
