"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  LogOut,
  Menu,
  User,
  Lock,
} from "lucide-react";
import type { DashboardUser } from "@/lib/auth-session";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { DashboardFooter } from "@/app/_components/dashboard/dashboard-footer";
import { DashboardPageBackNav } from "@/app/_components/dashboard/dashboard-page-back-nav";
import { ScrollToTop } from "@/app/_components/dashboard/scroll-to-top";
import { DashboardQuickActions } from "@/app/_components/dashboard/dashboard-quick-actions";
import {
  getDashboardHomeHref,
  getDashboardNavItems,
  getDashboardProfileHref,
  getDashboardNotificationsHref,
  getPrimaryAction,
  getSecondaryAction,
  type DashboardShellRole,
  type DashboardNavGroup,
} from "@/app/_components/dashboard/dashboard-nav";
import { cn } from "@/lib/utils";
import { useNotificationUnreadCount } from "@/lib/use-notification-unread-count";
import { useVendorAccess } from "@/lib/use-vendor-access";
import type { VendorSubscriptionDisplay, VendorSubscriptionDisplayKind } from "@/lib/vendor-subscription-display";
import {
  OnboardingProvider,
  useOnboarding,
} from "@/app/_components/onboarding/onboarding-engine";
import { OnboardingWelcomePresenter } from "@/app/_components/onboarding/onboarding-welcome-presenter";
import { SupportFloatButton } from "@/app/_components/support/support-float-button";

type DashboardShellProps = {
  children: React.ReactNode;
  role?: DashboardShellRole;
  session?: DashboardUser | null;
  status?: "loading" | "authenticated" | "unauthenticated";
  // For admin/collaborateur grouped navigation
  navGroups?: DashboardNavGroup[];
  permissions?: Set<string>;
  // Custom header actions for admin (e.g., Utilisateurs, Vendeurs buttons)
  headerActions?: React.ReactNode;
  // Vendor subscription status
  subscriptionStatus?: "active" | "inactive" | "past_due" | "cancelled" | "missing";
  subscriptionEndDate?: string | null;
  // Vendor promo access status
  promoStatus?: "active" | "revoked" | "expired" | "none";
  promoEndDate?: string | null;
  // Source of current access: "subscription" | "promo" | "none"
  accessSource?: "subscription" | "promo" | "none";
  // Situation réelle résolue côté serveur. Le shell ne l'affiche que sur la
  // page Vue d'ensemble (/dashboard/vendeur) ; la page Abonnement affiche
  // son propre message. Aucune autre page vendeur ne montre ces messages.
  subscriptionDisplay?: VendorSubscriptionDisplay | null;
};

export function DashboardShell({
  children,
  role = "client",
  session: sessionProp,
  status: statusProp,
  navGroups,
  permissions = new Set<string>(),
  headerActions,
  subscriptionStatus,
  promoStatus,
  accessSource,
  subscriptionDisplay,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { start } = useOnboarding();
  const mainRef = useRef<HTMLElement | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  const user = sessionProp ?? undefined;
  const status = statusProp;
  const isAuthenticated = Boolean(user);
  const dashboardHomeHref = getDashboardHomeHref(role);
  const profileHref = getDashboardProfileHref(role);
  const notificationsHref = getDashboardNotificationsHref(role);
  const navItems = getDashboardNavItems(role);
  const { unreadCount } = useNotificationUnreadCount(isAuthenticated);
  const buttonDisabled = status === "loading";

  // Vendor access : situation réelle résolue côté serveur par le layout
  // dédié, puis rafraîchie dynamiquement par useVendorAccess (interrogation
  // no-store du statut toutes les 30 s). Ainsi, l'accès promotionnel accordé
  // par un administrateur — comme un paiement confirmé — débloque les
  // cadenas sans reconnexion ni rechargement, et son expiration les
  // rétablit. Un accès promotionnel actif et un abonnement payant actif
  // donnent exactement les mêmes droits (`hasAccess`).
  //
  // En chargement ou en erreur transitoire du hook, on retombe sur la
  // situation serveur fournie par le layout : un blip réseau ne verrouille
  // jamais un vendeur dont l'accès vient d'être confirmé côté serveur.
  // Les anciens props (subscriptionStatus/promoStatus/accessSource) ne
  // servent que de dernier repli quand aucun affichage résolu n'existe.
  const vendorAccess = useVendorAccess({ enabled: role === "vendor" });
  const effectiveDisplay: VendorSubscriptionDisplay | null =
    role === "vendor" &&
    !vendorAccess.loading &&
    !vendorAccess.loadError &&
    vendorAccess.display.kind !== "unknown"
      ? vendorAccess.display
      : subscriptionDisplay ?? null;
  const hasAccess =
    role === "vendor"
      ? effectiveDisplay
        ? effectiveDisplay.hasAccess
        : subscriptionStatus === "active" ||
          promoStatus === "active" ||
          accessSource === "subscription" ||
          accessSource === "promo"
      : true;
  const showSubscriptionCountdown =
    pathname === "/dashboard/vendeur" ||
    pathname === "/dashboard/vendeur/abonnement";
  const paidCountdownEndDate =
    effectiveDisplay?.kind === "paid_active"
      ? effectiveDisplay.subscriptionEndDate
      : null;
  const paidCountdownDays =
    effectiveDisplay?.kind === "paid_active"
      ? effectiveDisplay.daysRemaining
      : null;
  // Message d'abonnement : affiché uniquement sur la Vue d'ensemble
  // (/dashboard/vendeur), à partir de la situation réelle résolue côté
  // serveur. La page Abonnement affiche son propre message ; toutes les
  // autres pages vendeur (points de vente, disponibilités, réservations…)
  // n'affichent jamais ces messages. Statut inconnu (erreur de lecture) :
  // aucun message inventé.
  const showSubscriptionMessage =
    role === "vendor" &&
    pathname === "/dashboard/vendeur" &&
    effectiveDisplay != null &&
    effectiveDisplay.kind !== "unknown";

  // Identifiant du parcours onboarding associé à ce dashboard (ou "public").
  const onboardingPathId: string =
    role === "vendor" ? "vendor"
    : role === "admin" ? "admin"
    : role === "collaborateur" ? "collaborateur"
    : role === "client" ? "client"
    : "public";

  // Le shell vendeur desserve des routes dynamiques dont le rendu RSC peut être
  // annulé par le navigateur (survol/refresh/navigation). Désactiver le prefetch
  // uniquement pour ce rôle évite ces rendus spéculatifs sans modifier le
  // comportement des dashboards client/admin/collaborateur.
  const linkPrefetch = role === "vendor" ? false : undefined;

  const primaryAction = getPrimaryAction(role);
  const secondaryAction = getSecondaryAction(role);

  // Determine active href for both flat and grouped navigation
  const allNavItems = navGroups
    ? navGroups.flatMap((group) => group.items)
    : navItems;

  const activeHref = allNavItems
    .filter((item) =>
      item.href === "/dashboard/recherches"
        ? pathname === item.href || pathname === "/resultats-recherche"
        : pathname === item.href || pathname.startsWith(`${item.href}/`)
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const isActive = (href: string) => activeHref === href;

  const handleSignOut = async () => {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  };

  const handleProfileClick = () => {
    router.push(profileHref);
  };

  const getUserAvatar = () => user?.image ?? null;

  const PrimaryActionIcon = primaryAction.icon;
  const SecondaryActionIcon = secondaryAction?.icon ?? null;

  // Filter nav groups based on permissions
  const filteredNavGroups = navGroups
    ? navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter(
            (item) => !item.requiredPermission || permissions.has(item.requiredPermission)
          ),
        }))
        .filter((group) => group.items.length > 0)
    : [];

  return (
    <OnboardingProvider>
      <meta name="robots" content="noindex,nofollow" />
      <div className={cn("min-h-screen bg-background flex", sidebarOpen && "overflow-hidden")}>
      <aside
        className={cn(
          "fixed inset-y-0 z-40 flex h-full flex-col bg-card transition-all duration-300 ease-in-out",
          sidebarCollapsed ? "w-16" : "w-64",
          "lg:left-0 lg:translate-x-0 lg:border-r lg:border-border",
          "right-0 lg:right-auto border-l border-border",
          sidebarOpen ? "translate-x-0" : "translate-x-full",
          "lg:translate-x-0"
        )}
        aria-label="Navigation du dashboard"
      >
        <div
          className={cn(
            "flex h-16 items-center justify-between border-b border-border px-4",
            sidebarCollapsed && "justify-center px-0"
          )}
        >
          <Link
            href={dashboardHomeHref}
            prefetch={linkPrefetch}
            className="flex items-center gap-2 font-bold text-lg"
            onClick={() => setSidebarOpen(false)}
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Image
                src="/brand/logo.png"
                alt="GazPoints"
                width={24}
                height={24}
                className="h-5 w-5 object-contain"
                style={{ width: "auto", height: "auto" }}
              />
            </span>
            {!sidebarCollapsed && (
              <span className="font-bold text-lg tracking-tight">GazPoints</span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? "Étendre le menu" : "Réduire le menu"}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="size-4" aria-hidden />
            ) : (
              <ChevronLeft className="size-4" aria-hidden />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-2" aria-label="Navigation principale">
          {filteredNavGroups.length > 0 ? (
            // Grouped navigation for admin/collaborateur
            filteredNavGroups.map((group) => (
              <div key={group.groupLabel} className="space-y-0.5">
                {!sidebarCollapsed && (
                  <p className="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    {group.groupLabel}
                  </p>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        prefetch={linkPrefetch}
                        onClick={() => setSidebarOpen(false)}
                        aria-current={active ? "page" : undefined}
                        data-tour-id={item.tourId}
                        className={cn(
                          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          sidebarCollapsed && "justify-center px-2"
                        )}
                      >
                        <Icon className={cn("size-4 shrink-0", sidebarCollapsed && "mx-auto")} aria-hidden />
                        {!sidebarCollapsed && <span>{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            // Flat navigation for client/vendor
            navItems.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              const isSubscriptionPage = item.href === "/dashboard/vendeur/abonnement";
              const isLocked = item.subscriptionRequired && !hasAccess;

              if (isLocked && !isSubscriptionPage) {
                // Render locked item with visual indicator
                return (
                  <div
                    key={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium",
                      "text-muted-foreground/50",
                      sidebarCollapsed && "justify-center px-2",
                      "relative cursor-not-allowed"
                    )}
                    aria-disabled="true"
                    title="Fonctionnalité réservée aux abonnés"
                  >
                    <div className="relative flex size-4 shrink-0" aria-hidden>
                      <Icon className="size-4" />
                      {!sidebarCollapsed && (
                        <Lock
                          className="absolute -top-0.5 -right-0.5 size-3.5 text-destructive/70"
                          aria-hidden
                        />
                      )}
                    </div>
                    {!sidebarCollapsed && (
                      <span className="relative">
                        {item.label}
                        <span className="ml-1.5 inline-flex size-3.5 items-center justify-center rounded-full bg-destructive/10 text-destructive/70">
                          <Lock className="size-2.5" aria-hidden />
                        </span>
                      </span>
                    )}
                  </div>
                );
              }

              // Normal active link (subscription page always accessible)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={linkPrefetch}
                  onClick={(e) => {
                    if (item.label === "Guide du dashboard") {
                      e.preventDefault()
                      start("client")
                    }
                    setSidebarOpen(false)
                  }}
                  aria-current={active ? "page" : undefined}
                  data-tour-id={item.tourId}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    sidebarCollapsed && "justify-center px-2"
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", sidebarCollapsed && "mx-auto")} aria-hidden />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                  {isSubscriptionPage && !hasAccess && showSubscriptionCountdown && !sidebarCollapsed && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                      <Lock className="size-2.5" aria-hidden />
                      Action requise
                    </span>
                  )}
                </Link>
              );
            })
          )}
        </nav>

        <div className={cn("space-y-2 border-t border-border p-3", sidebarCollapsed && "px-1")}>
          <div className={cn("flex items-center gap-3 rounded-lg px-3 py-2", sidebarCollapsed && "justify-center")}>
            <button
              type="button"
              onClick={handleProfileClick}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
              aria-label="Aller à mon profil"
            >
              {status === "loading" ? (
                <div className="animate-pulse rounded-full bg-muted" />
              ) : getUserAvatar() ? (
                <Image
                  src={getUserAvatar()!}
                  alt="Avatar utilisateur"
                  width={32}
                  height={32}
                  className="size-8 rounded-full object-cover"
                />
              ) : (
                <User className="size-5 text-primary" aria-hidden="true" />
              )}
            </button>
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={handleProfileClick}
                className="min-w-0 cursor-pointer text-left"
              >
                {status === "loading" ? (
                  <div className="space-y-2">
                    <div className="h-4 w-24 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-32 animate-pulse rounded bg-muted/50" />
                  </div>
                ) : (
                  <>
                    <p className="truncate text-sm font-medium text-foreground transition-colors hover:text-primary">
                      {user?.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {user?.email}
                    </p>
                  </>
                )}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              router.push(notificationsHref);
            }}
            className={cn(
              "relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              sidebarCollapsed && "justify-center px-1"
            )}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} non lue${unreadCount > 1 ? "s" : ""}` : "Notifications"}
          >
            <span className="relative flex size-4 shrink-0 items-center justify-center">
              <Bell className={cn("size-4", sidebarCollapsed && "mx-auto")} aria-hidden />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-4 text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </span>
            {!sidebarCollapsed && <span>Notifications</span>}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              sidebarCollapsed && "justify-center px-1"
            )}
            aria-label="Se déconnecter"
            disabled={buttonDisabled}
            suppressHydrationWarning
          >
            <LogOut className={cn("size-4 shrink-0", sidebarCollapsed && "mx-auto")} aria-hidden />
            {!sidebarCollapsed && <span>Déconnexion</span>}
          </button>
        </div>
      </aside>

      {/* Backdrop overlay mobile : ferme la sidebar au clic et verrouille le scroll */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-39 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <div
        className={cn(
          "dashboard-surface flex min-w-0 flex-1 flex-col",
          sidebarCollapsed ? "lg:ml-[calc(4rem+1px)]" : "lg:ml-[calc(16rem+1px)]"
        )}
      >
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-card/80 px-4 sm:px-6 lg:hidden">
          <Link
            href={dashboardHomeHref}
            prefetch={linkPrefetch}
            className="flex items-center gap-2 font-bold text-lg"
            onClick={() => setSidebarOpen(false)}
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Image
                src="/brand/logo.png"
                alt="GazPoints"
                width={24}
                height={24}
                className="h-5 w-5 object-contain"
                style={{ width: "auto", height: "auto" }}
              />
            </span>
            <span className="text-primary font-bold tracking-tight">GazPoints</span>
          </Link>
          <div className="flex items-center gap-1">
            <DashboardQuickActions />
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Ouvrir le menu"
              className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Menu className="size-5" aria-hidden />
              <span className="sr-only">Menu</span>
            </button>
          </div>
        </header>

        {/* Desktop : le logo et le titre vivent uniquement dans la sidebar.
            Le header desktop ne garde que les actions (pas de répétition). */}
        <header className="hidden lg:sticky lg:top-0 lg:z-10 lg:flex lg:h-14 lg:items-center lg:justify-end lg:gap-4 lg:border-b lg:border-border lg:bg-card/80 lg:px-8">
          <div className="flex items-center gap-3">
            {role !== "admin" && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => router.push(primaryAction.href)}
                  className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={primaryAction.ariaLabel}
                >
                  <PrimaryActionIcon className="size-4" />
                  {primaryAction.label}
                </Button>
                {secondaryAction && SecondaryActionIcon && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push(secondaryAction.href)}
                    className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={secondaryAction.ariaLabel}
                  >
                    <SecondaryActionIcon className="size-4" />
                    {secondaryAction.label}
                  </Button>
                )}
                {/* Subscription countdown indicator for vendor : uniquement
                    sur la Vue d'ensemble et la page Abonnement. */}
                {role === "vendor" && hasAccess && paidCountdownEndDate && paidCountdownDays !== null &&
                  showSubscriptionCountdown && (
                  (() => {
                    const days = paidCountdownDays
                    if (days > 7 || days < 0) return null
                    return (
                      <div
                        className={cn(
                          "flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium transition-colors",
                          days <= 1
                            ? "bg-destructive/10 text-destructive"
                            : days <= 3
                            ? "bg-amber-100 text-amber-800"
                            : "bg-orange-100 text-orange-800"
                        )}
                        aria-label={days <= 1 ? "Abonnement expire aujourd'hui" : `Abonnement expire dans ${days} jour${days > 1 ? "s" : ""}`}
                      >
                        <Clock className="size-3.5" aria-hidden />
                        <span className="hidden sm:inline">
                          {days <= 0 ? "Expiré" : `${days} j`}
                        </span>
                      </div>
                    )
                  })()
                )}
              </>
            )}
            {headerActions}
          </div>
          <div className="flex items-center gap-4">
            <DashboardQuickActions />
            <button
              type="button"
              onClick={handleProfileClick}
              className="flex cursor-pointer items-center gap-3 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary"
            >
              {status === "loading" ? (
                <div className="size-8 shrink-0 animate-pulse rounded-full bg-muted" />
              ) : (
                <>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    {getUserAvatar() ? (
                      <Image
                        src={getUserAvatar()!}
                        alt="Avatar utilisateur"
                        width={24}
                        height={24}
                        className="size-6 rounded-full object-cover"
                      />
                    ) : (
                      <User className="size-5 text-primary" aria-hidden="true" />
                    )}
                  </span>
                  <span className="hidden font-medium sm:block">{user?.name}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => router.push(notificationsHref)}
              className="relative flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Notifications"
            >
              <Bell className="size-5" />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 size-2.5 rounded-full bg-destructive text-white text-[10px] leading-none">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <LogOut className="size-4" aria-hidden />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </header>

        <main ref={mainRef} className="flex-1 overflow-auto">
          <div className="container mx-auto px-4 py-6 sm:px-6 lg:px-8">
            {status !== "loading" && (
              <DashboardPageBackNav
                role={role}
                position="top"
                linkPrefetch={linkPrefetch}
              />
            )}
            {showSubscriptionMessage && effectiveDisplay && (() => {
              const display = effectiveDisplay
              const isAlert =
                display.kind === "paid_expired" ||
                display.kind === "promo_expired" ||
                display.kind === "none"
              type VendorDisplayStyles = {
                container: string
                title: string
                text: string
                link: string
              }
              const styles = {
                paid_active: {
                  container: "border-emerald-200 bg-emerald-50",
                  title: "text-emerald-800",
                  text: "text-emerald-700",
                  link: "text-emerald-800",
                },
                promo_active: {
                  container: "border-blue-200 bg-blue-50",
                  title: "text-blue-800",
                  text: "text-blue-700",
                  link: "text-blue-800",
                },
                paid_expired: {
                  container: "border-red-200 bg-red-50",
                  title: "text-red-800",
                  text: "text-red-700",
                  link: "text-red-800",
                },
                promo_expired: {
                  container: "border-red-200 bg-red-50",
                  title: "text-red-800",
                  text: "text-red-700",
                  link: "text-red-800",
                },
                none: {
                  container: "border-amber-200 bg-amber-50",
                  title: "text-amber-800",
                  text: "text-amber-700",
                  link: "text-amber-800",
                },
                manual_pending: {
                  container: "border-amber-200 bg-amber-50",
                  title: "text-amber-800",
                  text: "text-amber-700",
                  link: "text-amber-800",
                },
                manual_rejected: {
                  container: "border-amber-200 bg-amber-50",
                  title: "text-amber-800",
                  text: "text-amber-700",
                  link: "text-amber-800",
                },
                unknown: {
                  container: "border-border bg-muted/30",
                  title: "text-foreground",
                  text: "text-muted-foreground",
                  link: "text-foreground",
                },
              }[display.kind]

              return (
                <div
                  className={cn(
                    "mb-6 rounded-lg border px-4 py-3 sm:p-4",
                    styles.container
                  )}
                  role={isAlert ? "alert" : "status"}
                >
                  <div className="flex items-start gap-2 sm:gap-3">
                    {isAlert ? (
                      <svg className={cn("mt-0.5 size-5 shrink-0", styles.title)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                        <path d="M12 9v4" />
                        <line x1={12} y1={17} x2={12.01} y2={17} />
                      </svg>
                    ) : (
                      <svg className={cn("mt-0.5 size-5 shrink-0", styles.title)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                        <circle cx={12} cy={12} r={10} />
                        <line x1={12} y1={16} x2={12} y2={12} />
                        <line x1={12} y1={8} x2={12.01} y2={8} />
                      </svg>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={cn("text-sm font-medium break-words", styles.title)}>{display.title}</p>
                      <p className={cn("mt-1 text-sm break-words", styles.text)}>{display.message}</p>
                      {display.kind !== "paid_active" && (
                        <div className="mt-3">
                          <a
                            href="/dashboard/vendeur/abonnement"
                            className={cn("inline-flex items-center gap-1 text-sm font-medium hover:underline", styles.link)}
                          >
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                              <rect x={1} y={4} width={22} height={16} rx={2} ry={2} />
                              <line x1={1} y1={10} x2={23} y2={10} />
                            </svg>
                            Gérer mon abonnement
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })()}
            {children}
            {status !== "loading" && (
              <DashboardPageBackNav
                role={role}
                position="bottom"
                linkPrefetch={linkPrefetch}
              />
            )}
          </div>
        </main>

        <DashboardFooter />
        <ScrollToTop scrollContainerRef={mainRef} />
      </div>
      <OnboardingWelcomePresenter />
      <SupportFloatButton pathId={onboardingPathId} />
    </div>
    </OnboardingProvider>
  );
}