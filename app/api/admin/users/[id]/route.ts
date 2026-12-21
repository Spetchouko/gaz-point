import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db"
import {
  user,
  adminAction,
  collaborateurPermission,
  pointDeVente,
  disponibilite,
  pointDeVenteTarif,
  pointDeVenteBouteille,
  pointDeVenteRating,
  reservation,
  avis,
} from "@/db/schema"
import { eq, and, inArray } from "drizzle-orm"
import {
  requireModuleApi,
  canModifyUserRole,
  revokeUserSessions,
} from "@/lib/session"
import {
  ADMIN_EMAIL_CHANGE_ERROR,
  isAuthRole,
  isSameAdminEmail,
  shouldClearCollaboratorPermissions,
} from "@/lib/auth-routing"

/**
 * PATCH /api/admin/users/[id]
 * Modifie les informations d'un utilisateur : nom, téléphone, rôle, isActive.
 * Protégé côté serveur : seul un administrateur peut modifier, et un collaborateur
 * ne peut jamais toucher à un compte administrateur ni rétrograder l'admin principal.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("utilisateurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await params
    const body = (await req.json().catch(() => null)) as {
      name?: string
      email?: string
      phoneNumber?: string | null
      role?: string
      isActive?: boolean
    } | null

    if (!body) {
      return NextResponse.json(
        { error: "Corps de requête invalide" },
        { status: 400 }
      )
    }

    const [existing] = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        role: user.role,
        emailVerified: user.emailVerified,
        isActive: user.isActive,
      })
      .from(user)
      .where(eq(user.id, id))
      .limit(1)

    if (!existing) {
      return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 })
    }

    // Empêcher l'admin de se modifier lui-même de façon incohérente (rôle/désactivation)
    if (existing.id === admin.id) {
      if (body.role && body.role !== existing.role) {
        return NextResponse.json(
          { error: "Vous ne pouvez pas changer votre propre rôle" },
          { status: 400 }
        )
      }
      if (body.isActive === false) {
        return NextResponse.json(
          { error: "Vous ne pouvez pas désactiver votre propre compte" },
          { status: 400 }
        )
      }
    }

    if (body.role !== undefined && !isAuthRole(body.role)) {
      return NextResponse.json(
        { error: "Le rôle demandé n'est pas valide." },
        { status: 400 }
      )
    }

    const roleChange =
      body.role !== undefined && body.role !== existing.role
    if (roleChange) {
      const roleDecision = await canModifyUserRole(
        admin,
        existing,
        body.role
      )
      if (!roleDecision.allowed) {
        return NextResponse.json(
          { error: roleDecision.reason ?? "Modification du rôle refusée." },
          { status: 403 }
        )
      }
      if (
        (body.role === "admin" || body.role === "collaborateur") &&
        existing.emailVerified !== true
      ) {
        return NextResponse.json(
          {
            error:
              "Le compte doit avoir une adresse email vérifiée avant de recevoir un rôle d'administration.",
          },
          { status: 400 }
        )
      }
    }

    if (
      admin.role === "collaborateur" &&
      (existing.role === "admin" || existing.role === "collaborateur")
    ) {
      return NextResponse.json(
        {
          error:
            "Un collaborateur ne peut pas modifier un compte administrateur ou collaborateur.",
        },
        { status: 403 }
      )
    }

    if (
      admin.role === "collaborateur" &&
      body.isActive === false &&
      (existing.role === "admin" || existing.role === "collaborateur")
    ) {
      return NextResponse.json(
        { error: "Un collaborateur ne peut pas désactiver un compte staff." },
        { status: 403 }
      )
    }

    // Ne jamais rétrograder l'administrateur principal
    if (body.role && body.role !== "admin" && existing.role === "admin") {
      const principal = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.role, "admin"))
        .orderBy(user.createdAt)
        .limit(1)
      if (principal[0]?.id === existing.id) {
        return NextResponse.json(
          { error: "L'administrateur principal ne peut pas être rétrogradé." },
          { status: 403 }
        )
      }
    }

    // Aucun changement direct d'adresse email n'est accepté sans confirmation
    // de l'ancienne et de la nouvelle adresse par le titulaire du compte.
    if (
      body.email !== undefined &&
      !isSameAdminEmail(existing.email, body.email)
    ) {
      return NextResponse.json(
        { error: ADMIN_EMAIL_CHANGE_ERROR },
        { status: 400 }
      )
    }

    const updates: Partial<typeof user.$inferInsert> = {}
    if (body.name !== undefined) updates.name = body.name
    if (body.phoneNumber !== undefined) updates.phoneNumber = body.phoneNumber || null
    if (body.role !== undefined) updates.role = body.role
    if (body.isActive !== undefined) updates.isActive = body.isActive
    if (roleChange) {
      // Tout nouveau collaborateur doit choisir un mot de passe personnel avant
      // d'accéder à son espace. Une rétrogradation retire ce verrou temporaire.
      updates.mustChangePassword = body.role === "collaborateur"
    }
    updates.updatedAt = new Date()

    // La suppression précède le changement de rôle. Si elle échoue, le compte
    // reste collaborateur sans permissions, jamais l'inverse.
    if (
      roleChange &&
      shouldClearCollaboratorPermissions(existing.role, body.role)
    ) {
      await db
        .delete(collaborateurPermission)
        .where(eq(collaborateurPermission.collaboratorId, id))
    }

    await db.update(user).set(updates).where(eq(user.id, id))

    if (roleChange || body.isActive === false) {
      await revokeUserSessions(id)
    }

    // Traçabilité de l'action administrative
    try {
      await db.insert(adminAction).values({
        id: crypto.randomUUID(),
        adminId: admin.id,
        targetType: "user",
        targetId: id,
        action: "update",
        details: JSON.stringify({
          name: updates.name,
          email: updates.email,
          phoneNumber: updates.phoneNumber,
          role: updates.role,
          isActive: updates.isActive,
        }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // Ne fait pas échouer la modification si la traçabilité échoue
    }

    return NextResponse.json({
      ok: true,
      message: "Utilisateur mis à jour avec succès",
      user: {
        id: existing.id,
        name: updates.name ?? existing.name,
        email: updates.email ?? existing.email,
        phoneNumber: updates.phoneNumber ?? existing.phoneNumber,
        role: updates.role ?? existing.role,
        isActive: updates.isActive ?? existing.isActive,
      },
    })
  } catch (err) {
    console.error("[admin/users/[id] PATCH] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la modification de l'utilisateur" },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/admin/users/[id]
 * Supprime un compte utilisateur (client, vendeur ou collaborateur).
 * Protégé côté serveur : seul un administrateur avec le module "utilisateurs"
 * peut supprimer. L'auto-suppression et la suppression de l'administrateur
 * principal sont interdites. Aucun verrou métier (abonnement, points de vente,
 * disponibilités, réservations) ne bloque la suppression. Les dépendances sont
 * gérées par les contraintes de clé étrangère (CASCADE / SET NULL).
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireModuleApi("utilisateurs")
    if (!staff) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 403 })
    }
    const admin = staff.user

    const { id } = await params

    const [existing] = await db
      .select({ id: user.id, name: user.name, email: user.email, role: user.role })
      .from(user)
      .where(eq(user.id, id))
      .limit(1)

    if (!existing) {
      return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 })
    }

    // Empêcher l'auto-suppression
    if (existing.id === admin.id) {
      return NextResponse.json(
        { error: "Vous ne pouvez pas supprimer votre propre compte" },
        { status: 400 }
      )
    }

    // Un collaborateur ne peut pas supprimer un compte staff.
    if (
      admin.role === "collaborateur" &&
      (existing.role === "admin" || existing.role === "collaborateur")
    ) {
      return NextResponse.json(
        {
          error:
            "Un collaborateur ne peut pas supprimer un compte administrateur ou collaborateur.",
        },
        { status: 403 }
      )
    }

    // Protéger l'administrateur principal
    if (existing.role === "admin") {
      const principal = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.role, "admin"))
        .orderBy(user.createdAt)
        .limit(1)
      if (principal[0]?.id === existing.id) {
        return NextResponse.json(
          { error: "L'administrateur principal ne peut pas être supprimé." },
          { status: 403 }
        )
      }
    }

    // Suppression effective en base.
    // Si l'utilisateur est un vendeur, supprimer d'abord ses points de vente
    // et toutes leurs données associées (les dépôts utilisent onDelete: "set
    // null" sur vendorId, ils doivent être supprimés explicitement pour éviter
    // les orphelins).
    if (existing.role === "vendor") {
      const vendorDepots = await db
        .select({ id: pointDeVente.id, name: pointDeVente.name })
        .from(pointDeVente)
        .where(eq(pointDeVente.vendorId, id))

      for (const depot of vendorDepots) {
        const depotId = depot.id

        // Compter et supprimer les données associées au dépôt.
        await db.delete(disponibilite).where(eq(disponibilite.pointId, depotId))
        await db
          .delete(pointDeVenteTarif)
          .where(eq(pointDeVenteTarif.pointDeVenteId, depotId))
        await db
          .delete(pointDeVenteBouteille)
          .where(eq(pointDeVenteBouteille.pointDeVenteId, depotId))
        await db.delete(pointDeVenteRating).where(eq(pointDeVenteRating.pointId, depotId))

        const avisIds = await db
          .select({ id: avis.id })
          .from(avis)
          .innerJoin(reservation, eq(avis.reservationId, reservation.id))
          .where(eq(reservation.pointId, depotId))
        if (avisIds.length > 0) {
          await db.delete(avis).where(
            inArray(avis.id, avisIds.map((a) => a.id))
          )
        }

        await db.delete(reservation).where(eq(reservation.pointId, depotId))
        await db.delete(pointDeVente).where(eq(pointDeVente.id, depotId))
      }
    }

    await db.delete(user).where(eq(user.id, id))

    // Traçabilité de l'opération
    try {
      await db.insert(adminAction).values({
        id: crypto.randomUUID(),
        adminId: admin.id,
        targetType: "user",
        targetId: id,
        action: "delete",
        details: JSON.stringify({ name: existing.name, email: existing.email, role: existing.role }),
        ipAddress: null,
        userAgent: null,
      })
    } catch {
      // Ne fait pas échouer la suppression si la traçabilité échoue
    }

    return NextResponse.json({
      ok: true,
      message: "Compte supprimé avec succès",
    })
  } catch (err) {
    console.error("[admin/users/[id] DELETE] error:", err)
    return NextResponse.json(
      { error: "Erreur lors de la suppression de l'utilisateur" },
      { status: 500 }
    )
  }
}
