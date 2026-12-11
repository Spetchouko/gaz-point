import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell"
import type { DashboardUser } from "@/lib/auth-session"
import { requireUser } from "@/lib/session"
import { getVendorShellAccessProps } from "@/lib/vendor-access"
import type { VendorSubscriptionDisplay } from "@/lib/vendor-subscription-display"

export const dynamic = "force-dynamic"

export default async function AvisLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireUser()

  // Pour les vendeurs, vérifier l'accès (abonnement ou promo) via la même
  // dérivation centrale que les autres layouts vendeur.
  // Pour les clients, pas de vérification nécessaire.
  let subscriptionStatus: "active" | "inactive" | "past_due" | "cancelled" | "missing" = "missing"
  let subscriptionEndDate: string | null = null
  let promoStatus: "active" | "revoked" | "expired" | "none" = "none"
  let promoEndDate: string | null = null
  let accessSource: "subscription" | "promo" | "none" = "none"
  let subscriptionDisplay: VendorSubscriptionDisplay | null = null

  if (user.role === "vendor") {
    const accessProps = await getVendorShellAccessProps(user.id, "avis/layout")
    subscriptionStatus = accessProps.subscriptionStatus
    subscriptionEndDate = accessProps.subscriptionEndDate
    promoStatus = accessProps.promoStatus
    promoEndDate = accessProps.promoEndDate
    accessSource = accessProps.accessSource
    subscriptionDisplay = accessProps.subscriptionDisplay
  }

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
      role={user.role === "vendor" ? "vendor" : "client"}
      session={sessionUser}
      status="authenticated"
      subscriptionStatus={subscriptionStatus}
      subscriptionEndDate={subscriptionEndDate}
      promoStatus={promoStatus}
      promoEndDate={promoEndDate}
      accessSource={accessSource}
      subscriptionDisplay={subscriptionDisplay}
    >
      {children}
    </DashboardShell>
  )
}
