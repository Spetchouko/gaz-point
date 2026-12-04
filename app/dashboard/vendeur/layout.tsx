import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell"
import type { DashboardUser } from "@/lib/auth-session"
import { requireVendor } from "@/lib/session"
import { withTransientRetry } from "@/lib/transient-retry"
import { checkVendorAccess } from "@/lib/vendor-access"

export const dynamic = "force-dynamic"

export default async function VendorLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireVendor()

  // Vérification centrale des droits (abonnement payé OU accès promotionnel).
  // Une seule requête combinée : pas de requêtes répétitives par élément de sidebar.
  let access: Awaited<ReturnType<typeof checkVendorAccess>>
  try {
    access = await withTransientRetry(
      () => checkVendorAccess(user.id),
      { attempts: 2, delayMs: 150, retryOnTimeout: true }
    )
  } catch (err) {
    console.error("[vendeur/layout] Vérification des droits injoignable:", err)
    // En cas d'indisponibilité transitoire de Neon, on considère « aucun accès »
    // pour ne pas ouvrir les fonctionnalités par erreur. Le vendeur pourra
    // réessayer en rafraîchissant.
    access = {
      hasAccess: false,
      accessSource: "none",
      status: "none",
      subscription: null,
      promo: null,
    }
  }

  const now = new Date()

  const subscriptionStatus: "active" | "inactive" | "past_due" | "cancelled" | "missing" = access.subscription
    ? (access.subscription.isActive
        ? "active"
        : (access.subscription.status as "inactive" | "past_due" | "cancelled"))
    : "missing"
  const subscriptionEndDate = access.subscription?.currentPeriodEnd
    ? access.subscription.currentPeriodEnd.toISOString()
    : null

  const promoActive = access.promo?.isActive ?? false
  const promoStatus: "active" | "revoked" | "expired" | "none" = promoActive
    ? "active"
    : access.promo?.status === "revoked"
      ? "revoked"
      : access.promo && access.promo.periodEnd &&
        access.promo.periodEnd <= now
        ? "expired"
      : "none"
  const promoEndDate = access.promo?.periodEnd
    ? access.promo.periodEnd.toISOString()
    : null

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
      subscriptionStatus={subscriptionStatus}
      subscriptionEndDate={subscriptionEndDate}
      promoStatus={promoStatus}
      promoEndDate={promoEndDate}
      accessSource={access.accessSource}
    >
      {children}
    </DashboardShell>
  )
}
