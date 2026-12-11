import {
  ADMIN_NAV_GROUPS,
  CLIENT_NAV_ITEMS,
  COLLABORATEUR_NAV_GROUPS,
  VENDOR_NAV_ITEMS,
  getDashboardHomeHref,
  type DashboardShellRole,
} from "@/app/_components/dashboard/dashboard-nav"

/**
 * Navigation haut / bas généralisée des dashboards.
 *
 * Module pur (aucun effet de bord) : il détermine, pour une route donnée,
 * la page parente réelle vers laquelle les boutons « Retour… » du haut et
 * du bas de page doivent mener, ainsi que le fil d'Ariane associé.
 *
 * Garanties :
 * - le modèle repris est celui de la fiche point de vente vendeur
 *   (bouton « Retour… » en haut, bouton du même type en bas) ;
 * - jamais de destination égale à la page courante (pas de boucle) ;
 * - jamais de page de connexion, de page externe ou de route inexistante :
 *   les destinations sont les parents réellement routés de chaque espace ;
 * - les rôles ne sont jamais mélangés : chaque espace revient dans son
 *   propre périmètre (vendeur → depot/vendeur, client → client,
 *   admin/collaborateur → admin/collaborateur).
 */

export type DashboardBackRole = DashboardShellRole

export type DashboardBackTarget = {
  /** Page parente réelle (toujours interne au dashboard). */
  href: string
  /** Libellé complet du bouton du bas, ex. « Retour à Mes points de vente ». */
  label: string
  /** Libellé du bouton du haut (plus court quand la parent est une liste). */
  topLabel: string
  /** true quand la page parente est une liste (points, disponibilités…). */
  isList: boolean
}

export type DashboardBreadcrumbCrumb = {
  label: string
  /** Absent pour le crumb courant (dernière étape, `aria-current`). */
  href?: string
}

const HOME_LABEL = "Vue d'ensemble"

type NavLabelEntry = { href: string; label: string }

function stripQuery(href: string): string {
  const [pathname] = href.split("?")
  return pathname
}

function navLabelEntries(role: DashboardBackRole): NavLabelEntry[] {
  if (role === "vendor") {
    return VENDOR_NAV_ITEMS.filter((item) => item.href !== "/").map((item) => ({
      href: stripQuery(item.href),
      label: item.label,
    }))
  }
  if (role === "admin") {
    return ADMIN_NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({ href: stripQuery(item.href), label: item.label })),
    )
  }
  if (role === "collaborateur") {
    return COLLABORATEUR_NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({ href: stripQuery(item.href), label: item.label })),
    )
  }
  return CLIENT_NAV_ITEMS.filter((item) => item.href !== "/").map((item) => ({
    href: stripQuery(item.href),
    label: item.label,
  }))
}

function labelForHref(role: DashboardBackRole, href: string): string | null {
  const entry = navLabelEntries(role).find((item) => item.href === href)
  return entry?.label ?? null
}

function isDashboardPath(pathname: string): boolean {
  return pathname === "/dashboard" || pathname.startsWith("/dashboard/")
}

/** Empêche tout retour vers une page de connexion. */
function isSafeBackDestination(pathname: string): boolean {
  if (!isDashboardPath(pathname)) return false
  if (pathname === "/dashboard") return false
  if (pathname.startsWith("/connexion")) return false
  return true
}

function target(
  href: string,
  label: string,
  options?: { topLabel?: string; isList?: boolean },
): DashboardBackTarget {
  return {
    href,
    label,
    topLabel: options?.topLabel ?? label,
    isList: options?.isList ?? false,
  }
}

function listTarget(href: string, label: string): DashboardBackTarget {
  return target(href, `Retour à ${label}`, {
    topLabel: "Retour à la liste",
    isList: true,
  })
}

function homeTarget(role: DashboardBackRole): DashboardBackTarget {
  return target(getDashboardHomeHref(role), `Retour à la ${HOME_LABEL}`)
}

/**
 * Page parente d'une route de dashboard, ou `null` quand la page est déjà
 * la racine de son espace (aucun retour pertinent, aucune boucle).
 */
export function resolveDashboardBackTarget(
  pathname: string,
  role: DashboardBackRole,
): DashboardBackTarget | null {
  if (!pathname || !isSafeBackDestination(pathname)) return null
  const homeHref = getDashboardHomeHref(role)

  // ── Racines des espaces : pas de retour (évite les boucles) ──────────
  if (pathname === homeHref) return null
  if (pathname === "/dashboard/client" && role === "client") return null
  if (pathname === "/dashboard/vendeur" && role === "vendor") return null
  if (pathname === "/dashboard/collaborateur" && role === "collaborateur") return null
  if (pathname === "/dashboard/admin") {
    // Un collaborateur qui travaille dans les routes admin revient à son
    // propre tableau de bord ; un administrateur y est déjà.
    return role === "collaborateur" ? homeTarget(role) : null
  }

  const segments = pathname.split("/").filter(Boolean)
  const match = (pattern: RegExp): RegExpMatchArray | null => pathname.match(pattern)

  // ── Vendeur : points de vente (modèle de référence) ──────────────────
  // L'ordre compte : « nouveau » et « modifier » avant le détail dynamique.
  let m = match(/^\/dashboard\/depot\/points\/nouveau$/)
  if (m) return listTarget("/dashboard/depot/points", "Mes points de vente")

  m = match(/^\/dashboard\/depot\/points\/([^/]+)\/modifier$/)
  if (m) {
    return target(`/dashboard/depot/points/${m[1]}`, "Retour aux informations du point de vente")
  }

  m = match(/^\/dashboard\/depot\/points\/([^/]+)$/)
  if (m) return listTarget("/dashboard/depot/points", "Mes points de vente")

  if (pathname === "/dashboard/depot/points") return homeTarget("vendor")

  // ── Vendeur : disponibilités ─────────────────────────────────────────
  if (pathname === "/dashboard/depot/disponibilites/nouvelle") {
    return listTarget("/dashboard/depot/disponibilites", "Mes disponibilités")
  }
  if (pathname === "/dashboard/depot/disponibilites-enregistrees") {
    return listTarget("/dashboard/depot/disponibilites", "Mes disponibilités")
  }
  if (pathname === "/dashboard/depot/disponibilites") return homeTarget("vendor")

  m = match(/^\/dashboard\/vendeur\/disponibilites\/([^/]+)$/)
  if (m) return listTarget("/dashboard/vendeur/disponibilites", "Mes disponibilités")

  // ── Vendeur : abonnement ─────────────────────────────────────────────
  if (pathname === "/dashboard/vendeur/abonnement/detail") {
    return target("/dashboard/vendeur/abonnement", "Retour à l'Abonnement")
  }

  // ── Vendeur : routes legacy réservations (shell vendeur) ─────────────
  if (
    pathname === "/dashboard/reservations/vendor" ||
    pathname === "/dashboard/reservations/verify"
  ) {
    return listTarget("/dashboard/depot/reservations", "Mes réservations")
  }

  // ── Administrateur / collaborateur ───────────────────────────────────
  if (pathname.startsWith("/dashboard/admin/")) {
    m = match(/^\/dashboard\/admin\/utilisateurs\/(clients|vendeurs|collaborateurs|administrateurs|tous)$/)
    if (m) return listTarget("/dashboard/admin/utilisateurs", "Utilisateurs")

    if (pathname === "/dashboard/admin/vendeurs/acces-promo") {
      return listTarget("/dashboard/admin/vendeurs", "Vendeurs")
    }

    if (pathname === "/dashboard/admin/publicite/nouvelle") {
      return listTarget("/dashboard/admin/publicite", "Annonces & Publicités")
    }
    // Pas de page de détail publicité : le parent réel est la liste.
    m = match(/^\/dashboard\/admin\/publicite\/[^/]+\/modifier$/)
    if (m) return listTarget("/dashboard/admin/publicite", "Annonces & Publicités")

    m = match(/^\/dashboard\/admin\/points-de-vente\/([^/]+)$/)
    if (m) return listTarget("/dashboard/admin/points-de-vente", "Points de vente")

    // Section de premier niveau de l'espace admin.
    if (segments.length === 3) {
      return pathname === "/dashboard/admin"
        ? homeTarget(role)
        : target("/dashboard/admin", `Retour à la ${HOME_LABEL}`)
    }
    // Sous-page administrative plus profonde : remonter d'un niveau.
    const parent = pathname.slice(0, pathname.lastIndexOf("/"))
    if (isSafeBackDestination(parent) && parent !== pathname) {
      const parentLabel = labelForHref(role, parent)
      return parentLabel
        ? listTarget(parent, parentLabel)
        : target(parent, "Retour à la section précédente")
    }
    return target("/dashboard/admin", `Retour à la ${HOME_LABEL}`)
  }

  if (pathname === "/dashboard/collaborateur" || pathname.startsWith("/dashboard/collaborateur/")) {
    if (segments.length <= 2) return null
    return homeTarget(role)
  }

  // ── Vendeur : sections de premier niveau et sous-pages ───────────────
  if (role === "vendor") {
    if (pathname.startsWith("/dashboard/depot/")) {
      // services, reservations… : la racine vendeur est la parente.
      if (segments.length === 3) return homeTarget("vendor")
      const parent = pathname.slice(0, pathname.lastIndexOf("/"))
      const parentLabel = labelForHref("vendor", parent)
      return parentLabel
        ? listTarget(parent, parentLabel)
        : target(parent, "Retour à la section précédente")
    }
    if (pathname.startsWith("/dashboard/vendeur/")) {
      if (segments.length === 3) return homeTarget("vendor")
      const parent = pathname.slice(0, pathname.lastIndexOf("/"))
      const parentLabel = labelForHref("vendor", parent)
      return parentLabel
        ? listTarget(parent, parentLabel)
        : target(parent, "Retour à la section précédente")
    }
    if (pathname === "/dashboard/avis") return homeTarget("vendor")
  }

  // ── Client : sections et sous-pages génériques ───────────────────────
  if (role === "client") {
    if (segments.length === 2) return homeTarget("client")
    if (segments.length > 2) {
      const parent = pathname.slice(0, pathname.lastIndexOf("/"))
      if (isSafeBackDestination(parent) && parent !== homeHref) {
        const parentLabel = labelForHref("client", parent)
        return parentLabel
          ? listTarget(parent, parentLabel)
          : target(parent, "Retour à la section précédente")
      }
      return homeTarget("client")
    }
  }

  // ── Repli sûr : racine de l'espace du rôle ───────────────────────────
  if (isSafeBackDestination(homeHref) && homeHref !== pathname) {
    return homeTarget(role)
  }
  return null
}

/** Libellés de détail pour les crumbs au delà de la section courante. */
function detailCrumbs(pathname: string): Array<{ label: string; href?: string }> {
  let m = pathname.match(/^\/dashboard\/depot\/points\/nouveau$/)
  if (m) return [{ label: "Nouveau point de vente" }]

  m = pathname.match(/^\/dashboard\/depot\/points\/([^/]+)\/modifier$/)
  if (m) {
    return [
      { label: "Détail du point de vente", href: `/dashboard/depot/points/${m[1]}` },
      { label: "Modifier le point de vente" },
    ]
  }

  m = pathname.match(/^\/dashboard\/depot\/points\/([^/]+)$/)
  if (m) return [{ label: "Détail du point de vente" }]

  if (pathname === "/dashboard/depot/disponibilites/nouvelle") {
    return [{ label: "Nouvelle disponibilité" }]
  }

  m = pathname.match(/^\/dashboard\/vendeur\/disponibilites\/([^/]+)$/)
  if (m) return [{ label: "Détail de la disponibilité" }]

  if (pathname === "/dashboard/vendeur/abonnement/detail") {
    return [{ label: "Détail de l'abonnement" }]
  }

  if (pathname === "/dashboard/admin/publicite/nouvelle") {
    return [{ label: "Nouvelle annonce" }]
  }

  m = pathname.match(/^\/dashboard\/admin\/publicite\/[^/]+\/modifier$/)
  if (m) return [{ label: "Modifier l'annonce" }]

  m = pathname.match(/^\/dashboard\/admin\/points-de-vente\/([^/]+)$/)
  if (m) return [{ label: "Détail du point de vente" }]

  m = pathname.match(
    /^\/dashboard\/admin\/utilisateurs\/(clients|vendeurs|collaborateurs|administrateurs|tous)$/,
  )
  if (m) {
    const labels: Record<string, string> = {
      clients: "Clients",
      vendeurs: "Vendeurs",
      collaborateurs: "Collaborateurs",
      administrateurs: "Administrateurs",
      tous: "Tous les utilisateurs",
    }
    return [{ label: labels[m[1]] ?? "Utilisateurs" }]
  }

  return []
}

/**
 * Fil d'Ariane de la page : racine de l'espace, section (lien réel), puis
 * étapes de détail. Le dernier crumb est la page courante (sans lien).
 */
export function resolveDashboardBreadcrumb(
  pathname: string,
  role: DashboardBackRole,
): DashboardBreadcrumbCrumb[] {
  if (!pathname || !isSafeBackDestination(pathname)) return []
  const homeHref = getDashboardHomeHref(role)

  if (pathname === homeHref) return [{ label: HOME_LABEL }]

  const crumbs: DashboardBreadcrumbCrumb[] = [{ label: HOME_LABEL, href: homeHref }]

  // Section correspondante : plus long préfixe de navigation connu.
  const entries = navLabelEntries(role)
    .filter((entry) => entry.href !== homeHref)
    .filter(
      (entry) => pathname === entry.href || pathname.startsWith(`${entry.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)
  const section = entries[0]

  if (section && section.href !== pathname) {
    crumbs.push({ label: section.label, href: section.href })
  }

  for (const crumb of detailCrumbs(pathname)) {
    crumbs.push(crumb)
  }

  if (section && section.href === pathname) {
    crumbs.push({ label: section.label })
  } else if (crumbs.length === 1) {
    // Aucune section connue : dernier segment lisible comme intitulé courant.
    const lastSegment = pathname.split("/").filter(Boolean).pop() ?? ""
    const label = lastSegment
      .replace(/-/g, " ")
      .replace(/^\w/, (letter) => letter.toUpperCase())
    crumbs.push({ label: label || HOME_LABEL })
  }

  // Dédoublonner les crumbs adjacents (même libellé et même lien).
  return crumbs.filter(
    (crumb, index) =>
      index === 0 ||
      crumb.label !== crumbs[index - 1]?.label ||
      crumb.href !== crumbs[index - 1]?.href,
  )
}

// ── Historique interne suivi ─────────────────────────────────────────────

/**
 * Réconcilie la pile des pages dashboard réellement visitées dans l'onglet
 * avec la page courante (chemin + recherche, pour préserver filtres et
 * pagination d'une liste).
 *
 * - arrivée sur une nouvelle page : elle est ajoutée ;
 * - retour arrière (bouton navigateur ou bouton Retour) : la pile est
 *   tronquée après la page retrouvée — la page précédente redevient celle
 *   qui précède dans la pile, jamais la page externe d'où l'on vient ;
 * - rechargement de la même page : aucun doublon.
 */
export function reconcileDashboardNavStack(
  stack: string[],
  currentFullPath: string,
  maxEntries = 30,
): string[] {
  if (!currentFullPath) return stack
  if (stack[stack.length - 1] === currentFullPath) return stack

  const existingIndex = stack.lastIndexOf(currentFullPath)
  if (existingIndex >= 0) {
    return stack.slice(0, existingIndex + 1)
  }

  const next = [...stack, currentFullPath]
  return next.length > maxEntries ? next.slice(next.length - maxEntries) : next
}

/** Chemin seul (sans la recherche) d'une entrée « chemin + recherche ». */
export function pathnameOfFullPath(fullPath: string): string {
  const [pathname] = fullPath.split("?")
  return pathname
}

/**
 * Une entrée d'historique suivi est utilisable comme destination de retour
 * si elle désigne une autre page du dashboard (jamais la page courante,
 * jamais une page externe ou de connexion : aucun historique exploitable
 * de ce type n'existe en accès direct).
 */
export function isUsableDashboardHistoryEntry(
  currentFullPath: string,
  candidateFullPath: string | null | undefined,
): boolean {
  if (!candidateFullPath) return false
  const candidatePathname = pathnameOfFullPath(candidateFullPath)
  const currentPathname = pathnameOfFullPath(currentFullPath)
  if (!candidatePathname || candidatePathname === currentPathname) return false
  if (candidateFullPath === currentFullPath) return false
  return isSafeBackDestination(candidatePathname)
}

/** Entrée précédente utilisable dans la pile réconciliée, le cas échéant. */
export function previousDashboardHistoryEntry(
  stack: string[],
  currentFullPath: string,
): string | null {
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const entry = stack[index]
    if (entry && isUsableDashboardHistoryEntry(currentFullPath, entry)) {
      return entry
    }
  }
  return null
}
