import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell"
import type { DashboardUser } from "@/lib/auth-session"
import { requireUser } from "@/lib/session"
import { withTransientRetry } from "@/lib/transient-retry"
import { checkVendorAccess } from "@/lib/vendor-access"

export const dynamic = "force-dynamic"

export default async function AvisLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireUser()

  // Pour les vendeurs, vérifier l'accès (abonnement ou promo)
  // Pour les clients, pas de vérification nécessaire
  let subscriptionStatus: "active" | "inactive" | "past_due" | "cancelled" | "missing" = "missing"
  let subscriptionEndDate: string | null = null
  let promoStatus: "active" | "revoked" | "expired" | "none" = "none"
  let promoEndDate: string | null = null
  let accessSource: "subscription" | "promo" | "none" = "none"

  if (user.role === "vendor") {
    let access: Awaited<ReturnType<typeof checkVendorAccess>>
    try {
      access = await withTransientRetry(
        () => checkVendorAccess(user.id),
        { attempts: 2, delayMs: 150, retryOnTimeout: true }
      )
    } catch (err) {
      console.error("[avis/layout] Vérification des droits injoignable:", err)
      access = {
        hasAccess: false,
        accessSource: "none",
        status: "none",
        subscription: null,
        promo: null,
      }
    }

    const now = new Date()

    subscriptionStatus = access.subscription
      ? (access.subscription.isActive
          ? "active"
          : (access.subscription.status as "inactive" | "past_due" | "cancelled"))
      : "missing"
    subscriptionEndDate = access.subscription?.currentPeriodEnd
      ? access.subscription.currentPeriodEnd.toISOString()
      : null

    const promoActive = access.promo?.isActive ?? false
    promoStatus = promoActive
      ? "active"
      : access.promo?.status === "revoked"
        ? "revoked"
        : access.promo && access.promo.periodEnd &&
          access.promo.periodEnd <= now
          ? "expired"
        : "none"
    promoEndDate = access.promo?.periodEnd
      ? access.promo.periodEnd.toISOString()
      : null
    accessSource = access.accessSource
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
    >
      {children}
    </DashboardShell>
  )
}