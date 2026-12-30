import "server-only"

import { cache } from "react"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import {
  collaborateurPermission,
  session as sessionTable,
  user,
} from "@/db/schema"
import { auth } from "@/lib/auth"
import {
  evaluateAccountAccess,
  getRoleDashboardPath,
  isAuthRole,
} from "@/lib/auth-routing"
import { withTransientRetry } from "@/lib/transient-retry"

/**
 * next/headers et next/navigation sont des API Server Components.
 * Elles sont importÃ©es de faÃ§on dynamique Ã  l'intÃ©rieur des fonctions qui en
 * ont besoin afin que ce module reste importable depuis des composants client
 * (ex. le layout collaborateur) sans bloquer le build Turbopack.
 */
async function getHeaders() {
  const { headers } = await import("next/headers")
  return headers()
}

async function getRedirect() {
  const { redirect } = await import("next/navigation")
  return redirect
}

export type ProRole = "vendor" | "admin" | "collaborateur"

import type { SessionUser } from "@/lib/session-types"
export type { SessionUser }

/**
 * Wrapper avec timeout pour Ã©viter les blocages infinis sur Neon/WSL
 * Applique le timeout Ã  CHAQUE tentative, pas au total des retentatives.
 */
async function withTimeoutPerAttempt<T>(
  operation: () => Promise<T>,
  ms: number
): Promise<T> {
  return Promise.race([
    operation(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout aprÃ¨s ${ms}ms`)), ms)
    ),
  ])
}

/**
 * RÃ©solution de session mÃ©moÃ¯sÃ©e par requÃªte React.
 *
 * Les layouts et les pages appellent tous deux requireUser()/requireAdmin()/
 * requireVendor() : sans ce cache, la mÃªme rÃ©solution Better Auth + le mÃªme
 * SELECT sur la table user sont rejouÃ©s Ã  chaque niveau de l'arbre RSC.
 * cache() est propre Ã  une requÃªte : aucune donnÃ©e de session n'est partagÃ©e
 * entre deux visiteurs ou entre deux requÃªtes.
 */
const getCurrentUserCached = cache(async (): Promise<SessionUser | null> => {
  // Cookie de session prÃ©sent â‡’ l'utilisateur EST probablement connectÃ©.
  // Sert Ã  distinguer Â« session non vÃ©rifiable Â» de Â« session absente Â» dans
  // le catch ci-dessous (voir plus bas).
  let hasSessionCookie = false

  try {
    const headers = await getHeaders()
    hasSessionCookie =
      headers.get("cookie")?.includes("better-auth.session_token") === true

    // Timeout de 8s et UNE SEULE relance pour respecter le budget
    // Vercel (10s total). La relance n'intervient qu'aprÃ¨s un Ã©chec : une
    // requÃªte SELECT by PK saine prend < 100ms en local, mais peut prendre
    // plusieurs secondes sur Neon/WSL en cas de latence ou de cold start.
    //
    // SANS cette relance, un blip Neon (fetch failed / timeout) faisait
    // retourner `null`, donc redirect("/connexion") : un vendeur connectÃ©
    // Ã©tait dÃ©connectÃ© involontairement Ã  la moindre anomalie transitoire.
    const session = await withTransientRetry(
      async () => withTimeoutPerAttempt(() => auth.api.getSession({ headers }), 8000),
      { attempts: 2, delayMs: 150, retryOnTimeout: true }
    )
    const userId = session?.user?.id
    if (!userId) return null

    const [account] = await withTransientRetry(async () =>
      withTimeoutPerAttempt(
        async () =>
          db
            .select({
              id: user.id,
              name: user.name,
              email: user.email,
              emailVerified: user.emailVerified,
              image: user.image,
              role: user.role,
              phoneNumber: user.phoneNumber,
              phoneVerified: user.phoneVerified,
              phoneNumberVerified: user.phoneNumberVerified,
              isActive: user.isActive,
              mustChangePassword: user.mustChangePassword,
              approvalStatus: user.approvalStatus,
              approvalRequestedAt: user.approvalRequestedAt,
              approvalProcessedAt: user.approvalProcessedAt,
              approvalProcessedBy: user.approvalProcessedBy,
              rejectionReason: user.rejectionReason,
              createdAt: user.createdAt,
              updatedAt: user.updatedAt,
              lastLoginAt: user.lastLoginAt,
            })
            .from(user)
            .where(eq(user.id, userId))
            .limit(1),
        3000
      ),
      { attempts: 1, delayMs: 0 }
    )

    const access = evaluateAccountAccess(account)
    if (!account || access.status !== "ready" || !access.role) return null

    return {
      ...account,
      role: access.role,
    }
  } catch (err) {
    console.error("[session] getCurrentUser error:", err)
    // Une erreur de lecture (rÃ©seau, timeout, DB indisponible) n'est PAS une
    // preuve d'absence de session : retourner `null` provoquerait
    // redirect("/connexion") et dÃ©connecterait un utilisateur connectÃ©.
    //
    // - Cookie de session prÃ©sent : on remonte l'erreur, la route affiche une
    //   page Â« rÃ©essayez Â» et la session reste intacte (jamais de dÃ©connexion
    //   involontaire).
    // - Aucun cookie : l'utilisateur n'est de toute faÃ§on pas connectÃ©, on
    //   retourne `null` pour que la redirection de connexion reste propre.
    if (hasSessionCookie) throw err
    return null
  }
})

export async function getCurrentUser(): Promise<SessionUser | null> {
  return getCurrentUserCached()
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await db.delete(sessionTable).where(eq(sessionTable.userId, userId))
}

/**
 * VÃ©rifie si un collaborateur doit changer son mot de passe temporaire.
 * Redirige uniquement les collaborateurs (role === 'collaborateur') qui ont
 * mustChangePassword = true vers la page obligatoire de changement de mot de passe.
 * Les comptes administrateurs, vendeurs et clients ne sont jamais impactÃ©s.
 */
export async function requirePasswordChangeIfNeeded(user: SessionUser): Promise<void> {
  if (user.role === "collaborateur" && user.mustChangePassword === true) {
    const redirect = await getRedirect()
    redirect("/mot-de-passe-temporaire")
  }
}

/**
 * Variantes pour les Route Handlers : ne redirigent jamais (un redirect()
 * lÃ¨ve NEXT_REDIRECT et serait avalÃ© par le try/catch du handler '500).
 * Retournent null si l'utilisateur n'est pas authentifiÃ© / n'a pas le rÃ´le.
 */
export async function getProUser(): Promise<{ user: SessionUser; role: ProRole } | null> {
  const user = await getCurrentUser()
  if (!user) return null
  const role = user.role ?? "client"
  if (role !== "vendor" && role !== "admin" && role !== "collaborateur") return null
  if (role === "collaborateur" && user.mustChangePassword === true) return null
  return { user, role: role as ProRole }
}

export async function getAdminUser(): Promise<SessionUser | null> {
  const user = await getCurrentUser()
  if (!user) return null
  if (user.role !== "admin") return null
  return user
}

/**
 * Variantes pour les Route Handlers : ne redirigent jamais (un redirect()
 * lÃ¨ve NEXT_REDIRECT et serait avalÃ© par le try/catch du handler '500).
 * Retournent null si l'utilisateur n'est pas authentifiÃ© / n'a pas le rÃ´le.
 */
export async function requireUser() {
  const user = await getCurrentUser()
  if (!user) {
    const redirect = await getRedirect()
    return redirect("/connexion")
  }
  // Seul un collaborateur avec mot de passe temporaire est redirigÃ©.
  // Les admins, vendeurs et clients ne sont jamais impactÃ©s.
  await requirePasswordChangeIfNeeded(user)
  return user
}

export async function requireVendor() {
  const user = await requireUser()
  if (user.role !== "vendor") {
    const redirect = await getRedirect()

    // Préserver l'URL de destination pour la redirection après connexion.
    // Lorsque le vendeur clique sur un lien de notification email, l'en-tête
    // referer contient l'URL cible avec l'identifiant de réservation. On le
    // restaure comme paramètre redirect pour revenir sur la bonne page
    // après authentification.
    let redirectTo: string
    try {
      const headers = await getHeaders()
      const referer = headers.get("referer")
      if (referer) {
        try {
          const refererUrl = new URL(referer)
          const refererPath = refererUrl.pathname + refererUrl.search
          if (refererPath.startsWith("/dashboard/")) {
            redirectTo = `/connexion?redirect=${encodeURIComponent(refererPath)}`
          } else {
            redirectTo = isAuthRole(user.role)
              ? getRoleDashboardPath(user.role)
              : "/connexion"
          }
        } catch {
          redirectTo = isAuthRole(user.role)
            ? getRoleDashboardPath(user.role)
            : "/connexion"
        }
      } else {
        redirectTo = isAuthRole(user.role)
          ? getRoleDashboardPath(user.role)
          : "/connexion"
      }
    } catch {
      redirectTo = isAuthRole(user.role)
        ? getRoleDashboardPath(user.role)
        : "/connexion"
    }

    redirect(redirectTo)
  }

  // La vÃ©rification des droits d'accÃ¨s (abonnement payÃ© OU accÃ¨s promotionnel)
  // est effectuÃ©e dans le layout vendeur via checkVendorAccess(). Le rÃ©sultat
  // est transmis Ã  DashboardShell qui verrouille les fonctionnalitÃ©s et affiche
  // un warning si !hasAccess. requireVendor ne redirige pas ici pour Ã©viter
  // toute boucle sur la page /dashboard/vendeur/abonnement qui doit rester
  // accessible aux vendeurs sans abonnement.
  return user
}

export async function requirePro() {
  const user = await requireUser()
  const role = user.role ?? "client"
  if (role !== "vendor" && role !== "admin" && role !== "collaborateur") {
    const redirect = await getRedirect()
    redirect("/dashboard/client")
  }
  return { user, role: role as ProRole }
}

export async function requireAdmin() {
  const user = await requireUser()
  if (user.role !== "admin") {
    const redirect = await getRedirect()
    redirect(
      isAuthRole(user.role)
        ? getRoleDashboardPath(user.role)
        : "/connexion"
    )
  }
  return user
}

export async function requireCollaborator() {
  const user = await requireUser()
  if (user.role !== "collaborateur" && user.role !== "admin") {
    const redirect = await getRedirect()
    redirect(
      isAuthRole(user.role)
        ? getRoleDashboardPath(user.role)
        : "/connexion"
    )
  }
  return user
}

export async function requireStaff(): Promise<StaffUser> {
  const staff = await getStaff()
  return staff
}

export async function getStaff(): Promise<StaffUser> {
  const user = await getCurrentUser()
  if (!user) {
    const redirect = await getRedirect()
    return redirect("/connexion-admin")
  }
  const role = user.role ?? "client"
  if (role !== "admin" && role !== "collaborateur") {
    const redirect = await getRedirect()
    redirect(
      isAuthRole(role)
        ? getRoleDashboardPath(role)
        : "/connexion"
    )
  }
  await requirePasswordChangeIfNeeded(user)
  const permissions =
    role === "admin"
      ? new Set<AdminModule>(ADMIN_MODULES)
      : await getAdminPermissions(user.id)
  return { user, role: role as "admin" | "collaborateur", permissions }
}

export type StaffUser = {
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>
  role: "admin" | "collaborateur"
  permissions: Set<AdminModule>
}

export type AdminModule =
  | "utilisateurs"
  | "clients"
  | "vendeurs"
  | "disponibilites"
  | "reservations"
  | "publicite"
  | "collaborateurs"
  | "marketing"
  | "avis"
  | "statistiques"

export const ADMIN_MODULES: AdminModule[] = [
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
] as const

export async function getAdminPermissions(userId: string): Promise<Set<AdminModule>> {
  const rows = await db
    .select({ module: collaborateurPermission.module })
    .from(collaborateurPermission)
    .where(eq(collaborateurPermission.collaboratorId, userId))
  return new Set(rows.map((r) => r.module as AdminModule))
}

export async function requireStaffModule(module: AdminModule): Promise<StaffUser> {
  const staff = await getStaff()
  if (staff.role !== "admin" && !staff.permissions.has(module)) {
    const redirect = await getRedirect()
    redirect("/dashboard/admin")
  }
  return staff
}

export function canAccessModule(
  staff: Pick<StaffUser, "role" | "permissions">,
  module: AdminModule
): boolean {
  return staff.role === "admin" || staff.permissions.has(module)
}

export interface AdminNavItem {
  href: string
  label: string
  icon: string
  module: AdminModule
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { href: "/dashboard/admin", label: "Vue d'ensemble", icon: "LayoutDashboard", module: "statistiques" },
  { href: "/dashboard/admin/utilisateurs", label: "Gestion des utilisateurs", icon: "Users", module: "utilisateurs" },
  { href: "/dashboard/admin/vendeurs", label: "Gestion des vendeurs", icon: "Store", module: "vendeurs" },
  { href: "/dashboard/admin/reservations", label: "Gestion des rÃ©servations", icon: "Calendar", module: "reservations" },
  { href: "/dashboard/admin/disponibilites", label: "DisponibilitÃ©s", icon: "Package", module: "disponibilites" },
  { href: "/dashboard/admin/publicite", label: "Annonces & publicitÃ©s", icon: "Truck", module: "publicite" },
  { href: "/dashboard/admin/points-de-vente", label: "Points de vente", icon: "Package", module: "vendeurs" },
  { href: "/dashboard/admin/statistiques", label: "Statistiques et Analytics", icon: "BarChart3", module: "statistiques" },
  { href: "/dashboard/admin/collaborateurs", label: "Collaborateurs & permissions", icon: "ShieldUser", module: "collaborateurs" },
  { href: "/dashboard/admin/profil", label: "Mon profil", icon: "User", module: "statistiques" },
] as const

export async function isPrincipalAdmin(userId: string): Promise<boolean> {
  const [first] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.role, "admin"))
    .orderBy(user.createdAt)
    .limit(1)
  return Boolean(first && first.id === userId)
}

export async function canModifyUserRole(
  actor: Pick<SessionUser, "id" | "role">,
  target: Pick<SessionUser, "id" | "role">,
  desiredRole?: string
): Promise<{ allowed: boolean; reason?: string }> {
  if (desiredRole !== undefined && !isAuthRole(desiredRole)) {
    return { allowed: false, reason: "Le rÃ´le demandÃ© n'est pas valide." }
  }

  if (actor.role !== "admin") {
    if (target.role === "admin") {
      return {
        allowed: false,
        reason: "Un collaborateur ne peut pas modifier un compte administrateur.",
      }
    }
    if (
      desiredRole !== undefined &&
      desiredRole !== target.role &&
      (desiredRole === "admin" || desiredRole === "collaborateur")
    ) {
      return {
        allowed: false,
        reason:
          "Un collaborateur ne peut pas attribuer un rÃ´le administrateur ou collaborateur.",
      }
    }
  }

  if (
    target.role === "admin" &&
    desiredRole !== undefined &&
    desiredRole !== "admin" &&
    (await isPrincipalAdmin(target.id))
  ) {
    return {
      allowed: false,
      reason: "L'administrateur principal ne peut pas Ãªtre rÃ©trogradÃ©.",
    }
  }

  return { allowed: true }
}

export async function requireModule(module: AdminModule): Promise<StaffUser> {
  const staff = await getStaff()
  if (!canAccessModule(staff, module)) {
    const redirect = await getRedirect()
    redirect("/dashboard/admin")
  }
  return staff
}

/**
 * API-compatible versions that return null instead of redirecting.
 * Use these in Route Handlers (API routes).
 */

export async function getStaffApi(): Promise<StaffUser | null> {
  const user = await getCurrentUser()
  if (!user) return null
  const role = user.role ?? "client"
  if (role !== "admin" && role !== "collaborateur") return null
  if (role === "collaborateur" && user.mustChangePassword === true) return null
  const permissions =
    role === "admin"
      ? new Set<AdminModule>(ADMIN_MODULES)
      : await getAdminPermissions(user.id)
  return { user, role: role as "admin" | "collaborateur", permissions }
}

export async function requireStaffApi(): Promise<StaffUser | null> {
  return getStaffApi()
}

export async function requireModuleApi(module: AdminModule): Promise<StaffUser | null> {
  const staff = await getStaffApi()
  if (!staff || !canAccessModule(staff, module)) {
    console.error("[requireModuleApi] AccÃ¨s refusÃ© - module:", module, "staff:", staff?.role, "permissions:", staff?.permissions)
    return null
  }
  return staff
}

export async function requireAdminApi(): Promise<SessionUser | null> {
  const user = await getCurrentUser()
  if (!user) return null
  if (user.role !== "admin") return null
  return user
}

export async function requireCollaboratorApi(): Promise<SessionUser | null> {
  const user = await getCurrentUser()
  if (!user) return null
  const role = user.role ?? "client"
  if (role !== "collaborateur" && role !== "admin") return null
  if (role === "collaborateur" && user.mustChangePassword === true) return null
  return user
}

