import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell"
import type { DashboardUser } from "@/lib/auth-session"
import { requireVendor } from "@/lib/session"
import { withTransientRetry } from "@/lib/transient-retry"
import { checkVendorAccess } from "@/lib/vendor-access"
import { UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY } from "@/lib/vendor-subscription-display"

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
    // réessayer en rafraîchissant. Le statut d'affichage reste « unknown » :
    // aucun message d'abonnement inventé n'est montré sur erreur de lecture.
    access = {
      hasAccess: false,
      accessSource: "none",
      status: "none",
      subscription: null,
      promo: null,
      display: UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY,
    }
  }

  // Les props hérités du shell sont dérivés de la situation réelle
  // résolue (`access.display.kind`), jamais du statut brut en base :
  // une ligne `active` dont la période est dépassée ne doit pas rester
  // « active » côté shell.
  const subscriptionStatus: "active" | "inactive" | "past_due" | "cancelled" | "missing" =
    access.display.kind === "paid_active"
      ? "active"
      : access.display.kind === "paid_expired"
        ? access.subscription?.status === "cancelled"
          ? "cancelled"
          : access.subscription?.status === "past_due"
            ? "past_due"
            : "inactive"
        : "missing"
  const subscriptionEndDate = access.display.subscriptionEndDate

  const promoStatus: "active" | "revoked" | "expired" | "none" =
    access.display.kind === "promo_active"
      ? "active"
      : access.display.kind === "promo_expired"
        ? access.promo?.status === "revoked"
          ? "revoked"
          : "expired"
        : "none"
  const promoEndDate = access.display.promoEndDate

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
      accessSource={access.display.accessSource}
      subscriptionDisplay={access.display}
    >
      {children}
    </DashboardShell>
  )
}
