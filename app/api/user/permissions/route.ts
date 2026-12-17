import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/session"

/**
 * API route returning the user permissions based on their role.
 * 
 * - Admin: returns all dashboard permission keys
 * - Collaborateur: returns permissions from the collaborateurPermission table
 * - Client/Vendor: returns empty permissions array
 * 
 * @returns Permission data based on user role
 * @throws {501} Method not allowed (only GET supported)
 */
export async function GET() {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
    }

    const role = user.role ?? "client"

    // Admin a toutes les permissions du tableau de bord
    if (role === "admin") {
      const allModules = [
        "utilisateurs",
        "clients",
        "vendeurs",
        "disponibilites",
        "reservations",
        "publicite",
        "collaborateurs",
        "marketing",
        "avis",
        "statistiques",
        "abonnements",
      ]
      return NextResponse.json({
        role,
        permissions: allModules,
      })
    }

    // Collaborateur a ses permissions assignées en base
    if (role === "collaborateur") {
      try {
        const { getAdminPermissions } = await import("@/lib/session")
        const permissions = await getAdminPermissions(user.id)
        return NextResponse.json({
          role,
          permissions: Array.from(permissions),
        })
      } catch (importError) {
        // Fallback si getAdminPermissions n'est pas disponible
        return NextResponse.json({
          role,
          permissions: [],
        })
      }
    }

    // Client et vendor n'ont pas de permissions admin
    return NextResponse.json({
      role,
      permissions: [],
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    // Log l'erreur en console pour le débogage (non exposée au client)
    console.error("[api/user/permissions] unexpected error:", message)
    // Retourner des permissions vides plutôt que 500 pour ne pas casser l'UI
    return NextResponse.json({
      role: "client",
      permissions: [],
      warning: "Impossible de charger les permissions",
    }, { status: 200 })
  }
}