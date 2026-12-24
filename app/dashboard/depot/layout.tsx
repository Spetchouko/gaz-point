import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell"
import type { DashboardUser } from "@/lib/auth-session"
import { requireVendor } from "@/lib/session"
import { getVendorShellAccessProps } from "@/lib/vendor-access"

export const dynamic = "force-dynamic"

/**
 * Coquille dédiée des pages dépôt (points de vente, disponibilités,
 * réservations, services).
 *
 * Avant ce layout, ces pages étaient enveloppées par le shell client du
 * layout racine, rendu sans aucune information d'accès : la sidebar
 * verrouillait donc toutes les entrées soumises à l'abonnement, y compris
 * pour un vendeur en accès promotionnel actif (alors que la Vue
 * d'ensemble, servie par le layout vendeur, était débloquée).
 *
 * Les droits sont résolus ici, côté serveur, par la même vérification
 * centrale que les autres layouts vendeur (`getVendorShellAccessProps`,
 * abonnement payant OU accès promotionnel, dates réelles). Le layout
 * racine traite `/dashboard/depot` comme une route à coquille dédiée et
 * ne rend pas de second shell.
 */
export default async function DepotLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireVendor()

  const accessProps = await getVendorShellAccessProps(user.id, "depot/layout")

  const sessionUser: DashboardUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    role: user.role ?? null,
    emailVerified: user.emailVerified,
    isActive: user.isActive ?? null,
    phoneNumber: user.phoneNumber ?? null,
    createdAt: user.createdAt ?? null,
    lastLoginAt: user.lastLoginAt ?? null,
    mustChangePassword: user.mustChangePassword ?? null,
  }

  return (
    <DashboardShell
      role="vendor"
      session={sessionUser}
      status="authenticated"
      {...accessProps}
    >
      {children}
    </DashboardShell>
  )
}
