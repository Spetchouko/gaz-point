import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell"
import type { DashboardUser } from "@/lib/auth-session"
import { requireUser } from "@/lib/session"
import { withTransientRetry } from "@/lib/transient-retry"
import { checkVendorAccess } from "@/lib/vendor-access"
import {
  UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY,
  type VendorSubscriptionDisplay,
} from "@/lib/vendor-subscription-display"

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
  let subscriptionDisplay: VendorSubscriptionDisplay | null = null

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
        display: UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY,
      }
    }

    // Props hérités dérivés de la situation réelle résolue, jamais brut.
    subscriptionStatus =
      access.display.kind === "paid_active"
        ? "active"
        : access.display.kind === "paid_expired"
          ? access.subscription?.status === "cancelled"
            ? "cancelled"
            : access.subscription?.status === "past_due"
              ? "past_due"
              : "inactive"
          : "missing"
    subscriptionEndDate = access.display.subscriptionEndDate

    promoStatus =
      access.display.kind === "promo_active"
        ? "active"
        : access.display.kind === "promo_expired"
          ? access.promo?.status === "revoked"
            ? "revoked"
            : "expired"
          : "none"
    promoEndDate = access.display.promoEndDate
    accessSource = access.display.accessSource
    subscriptionDisplay = access.display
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