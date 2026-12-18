"use client";
import { useEffect, useRef } from "react";
import { DashboardClientLayout } from "@/app/_components/dashboard/client-layout";
import { DashboardShell } from "@/app/_components/dashboard/dashboard-shell";
import { useRouter, usePathname } from "next/navigation";
import { useDashboardSession, useAutoRefreshSession } from "@/lib/auth-session";
import { isUnauthenticatedRequest, requestJson } from "@/lib/client-request";

function VendorRouteRedirect({ to }: { to: string }) {
  const router = useRouter();

  useEffect(() => {
    router.replace(to);
  }, [router, to]);

  return (
    <DashboardShell role="vendor" status="loading">
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
        Redirection…
      </div>
    </DashboardShell>
  );
}

export default function DashboardClientLayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const redirectingToLoginRef = useRef(false);

  // Les espaces admin, vendeur, dépôt, collaborateur et avis ont leur propre
  // coquille (sidebar + en-tête + footer) dans leur layout dédié. La
  // protection de ces routes est assurée côté serveur par
  // requireVendor()/requireAdmin()/requireCollaborator() dans leurs layouts
  // respectifs. Aucun effet de redirection client n'est nécessaire pour ces
  // routes : l'exécuter provoquerait des redirections intempestives vers
  // /connexion à chaque fois que Better Auth retourne temporairement null
  // lors d'une navigation (re-fetch de session, focus de fenêtre, blip
  // réseau sur Neon).
  //
  // Le dépôt est inclus ici depuis le déblocage promotionnel complet : son
  // layout dédié rend le shell vendeur avec les droits résolus côté serveur
  // (abonnement payant OU accès promotionnel). L'ancien shell client rendu
  // ici pour le dépôt ne recevait aucun statut d'accès et verrouillait donc
  // toute la sidebar, même en accès promotionnel actif.
  const hasDedicatedShell =
    pathname.startsWith("/dashboard/admin") ||
    pathname.startsWith("/dashboard/vendeur") ||
    pathname === "/dashboard/depot" ||
    pathname.startsWith("/dashboard/depot/") ||
    pathname.startsWith("/dashboard/collaborateur") ||
    pathname === "/dashboard/avis" ||
    pathname.startsWith("/dashboard/avis/");

  // useDashboardSession est appelé inconditionnellement (règle React : les
  // hooks ne doivent pas être appelés conditionnellement). Pour les routes
  // avec coquille dédiée, son résultat est ignoré car le serveur a déjà
  // résolu la session. Better Auth met en cache la session en mémoire, donc
  // l'appel n'entraîne pas de nouveau fetch réseau inutile.
  const { status, user, isAuthenticated, isLoading } =
    useDashboardSession();

  // Le rafraîchissement automatique au focus n'est activé que pour les
  // routes client. Les routes dédiées sont protégées côté serveur.
  useAutoRefreshSession(!hasDedicatedShell);

  // Confirmation de l'absence de session : uniquement pour les routes
  // client. Une erreur temporaire de récupération de session ne doit jamais
  // être interprétée comme une déconnexion pour les routes protégées
  // côté serveur (vendor/admin/collaborateur).
  useEffect(() => {
    if (hasDedicatedShell) return;
    if (isLoading) return;
    if (isAuthenticated) {
      redirectingToLoginRef.current = false;
      return;
    }
    if (redirectingToLoginRef.current) return;

    const controller = new AbortController();
    let cancelled = false;

    async function confirmInvalidSession() {
      try {
        await requestJson(
          "/api/user/me",
          {
            headers: { Accept: "application/json" },
            cache: "no-store",
            signal: controller.signal,
          }
        );
      } catch (error) {
        if (cancelled || !isUnauthenticatedRequest(error)) return;
        if (redirectingToLoginRef.current) return;
        redirectingToLoginRef.current = true;
        const currentPath =
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : pathname;
        router.replace(
          `/connexion?redirect=${encodeURIComponent(currentPath)}`
        );
      }
    }

    void confirmInvalidSession();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [hasDedicatedShell, isLoading, isAuthenticated, pathname, router]);

  if (hasDedicatedShell) {
    return <>{children}</>;
  }

  const isVendorUser = user?.role === "vendor";

  // Le dépôt a sa coquille dédiée côté serveur (voir hasDedicatedShell) :
  // il ne transite plus par ce shell client. Restent ici les rares routes
  // génériques rendues avec le shell vendeur ; celui-ci résout l'accès
  // dynamiquement via useVendorAccess (payant actif OU promo actif).
  const usesVendorShell =
    pathname === "/dashboard/reservations/vendor" ||
    pathname === "/dashboard/reservations/verify";

  if (usesVendorShell) {
    return (
      <DashboardShell role="vendor" session={user} status={status}>
        {children}
      </DashboardShell>
    );
  }

  // Redirige un vendeur connecté vers ses propres pages quand il atterrit
  // sur une route générique partagée avec les clients.
  if (isVendorUser) {
    const vendorRedirects: Record<string, string> = {
      "/dashboard/notifications": "/dashboard/vendeur/notifications",
      "/dashboard/historique": "/dashboard/vendeur/historique",
      "/dashboard/parametres": "/dashboard/vendeur/parametres",
      "/dashboard/profil": "/dashboard/vendeur/profil",
      "/dashboard/reservations": "/dashboard/depot/reservations",
      "/dashboard/recherches": "/dashboard/vendeur/resultats-recherche",
    };
    const redirectTo = vendorRedirects[pathname];
    if (redirectTo) {
      return <VendorRouteRedirect to={redirectTo} />;
    }
  }

  // Toujours afficher le contenu : pas de retour null pendant le loading,
  // ce qui supprimerait le clignotement et le retour à la page de connexion.
  return (
    <DashboardClientLayout session={user} status={status}>
      {children}
    </DashboardClientLayout>
  );
}
