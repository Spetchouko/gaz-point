import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell"
import type { DashboardUser } from "@/lib/auth-session"
import { requireVendor } from "@/lib/session"
import { withTransientRetry } from "@/lib/transient-retry"
import { db } from "@/db"
import { vendorSubscription, vendorPromoAccess } from "@/db/schema"
import { eq, and } from "drizzle-orm"

export const dynamic = "force-dynamic"

/** Abonnement payant du vendeur (au plus un enregistrement). */
function loadSubscription(vendorId: string) {
  return db
    .select()
    .from(vendorSubscription)
    .where(eq(vendorSubscription.vendorId, vendorId))
    .limit(1)
}

/** Accès promotionnel actif du vendeur (expire le plus tôt en premier). */
function loadPromoAccess(vendorId: string) {
  return db
    .select()
    .from(vendorPromoAccess)
    .where(
      and(
        eq(vendorPromoAccess.vendorId, vendorId),
        eq(vendorPromoAccess.status, "active")
      )
    )
    .orderBy(vendorPromoAccess.periodEnd)
    .limit(1)
}

export default async function VendorLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireVendor()

  // L'abonnement conditionne les fonctionnalités, JAMAIS la session.
  // Une indisponibilité transitoire de Neon ne doit pas faire échouer le
  // rendu de la page : on retente une fois, puis on considère « aucun accès »
  // (le proxy reste le point de contrôle réel de l'abonnement).
  let sub: Awaited<ReturnType<typeof loadSubscription>> = []
  let promo: Awaited<ReturnType<typeof loadPromoAccess>> = []
  try {
    ;[sub, promo] = await withTransientRetry(
      async () =>
        Promise.all([loadSubscription(user.id), loadPromoAccess(user.id)]),
      { attempts: 2, delayMs: 150, retryOnTimeout: true }
    )
  } catch (err) {
    console.error("[vendeur/layout] Abonnement injoignable, page affichée sans statut:", err)
  }

  const now = new Date()

  const subscription = sub[0]
  const promoAccess = promo[0]

  const subPeriodEnd = subscription?.currentPeriodEnd ? new Date(subscription.currentPeriodEnd) : null
  const subActive = subscription?.status === "active" && subPeriodEnd && subPeriodEnd > now

  const promoPeriodEnd = promoAccess?.periodEnd ? new Date(promoAccess.periodEnd) : null
  const promoActive = promoAccess && promoPeriodEnd && promoPeriodEnd > now

  const hasAccess = subActive || promoActive
  const accessSource = subActive ? "subscription" : promoActive ? "promo" : "none"
  const subscriptionStatus: "active" | "inactive" | "past_due" | "cancelled" | "missing" = subActive
    ? "active"
    : (subscription?.status as "inactive" | "past_due" | "cancelled" | "missing") ?? "missing"
  const subscriptionEndDate = subscription?.currentPeriodEnd?.toISOString() ?? null
  const promoEndDate = promoAccess?.periodEnd?.toISOString() ?? null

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
      promoStatus={promoActive ? "active" : (promoAccess?.status as "revoked" | "expired" | "none") ?? "none"}
      promoEndDate={promoEndDate}
      accessSource={accessSource}
    >
      {children}
    </DashboardShell>
  )
}
