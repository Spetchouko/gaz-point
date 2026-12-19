import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { getAuthenticatedAccountAccess } from "@/lib/auth-access"
import { db } from "@/db"
import { vendorSubscription, vendorPromoAccess } from "@/db/schema"
import { eq, desc } from "drizzle-orm"
import { resolveVendorSubscriptionDisplay } from "@/lib/vendor-subscription-display"
import {
  ACCOUNT_ACCESS_ERROR_CODES,
  CLIENT_RESULTS_PATH,
  RESULTS_PATH,
  resolveDashboardAccess,
  resolveClientResultsAccess,
} from "@/lib/auth-routing"
import { withTransientRetry } from "@/lib/transient-retry"
import { optionalEnv } from "@/lib/env"

/** Résultat de vérification d'accès vendeur. */
type VendorAccessResult = {
  hasAccess: boolean
  source: "subscription" | "promo" | "none"
  subscriptionStatus?: "active" | "inactive" | "past_due" | "cancelled" | "missing"
  subscriptionEndDate?: string | null
  promoEndDate?: string | null
  reason?: "expired" | "missing" | "revoked"
}

// Aucun cache mémoire de l'accès vendeur ici : un résultat mis en cache
// maintenait les anciens droits jusqu'à 30 s après une attribution, une
// révocation ou une expiration promotionnelle. Les deux lectures sont
// indexées par vendorId et déjà couvertes par un timeout court avec
// retry transitoire ; la fraîcheur prime pour que l'attribution d'un
// accès promotionnel débloque immédiatement, sans reconnexion.

function redirectTo(req: NextRequest, pathname: string): NextResponse {
  return NextResponse.redirect(new URL(pathname, req.url))
}

/** Redirection vers la connexion en conservant la page demandée. */
function redirectToLoginFrom(
  req: NextRequest,
  loginPath = "/connexion"
): NextResponse {
  const loginUrl = new URL(loginPath, req.url)
  if (loginPath === "/connexion") {
    loginUrl.searchParams.set(
      "redirect",
      `${req.nextUrl.pathname}${req.nextUrl.search}`
    )
  }
  return NextResponse.redirect(loginUrl)
}

function loginPathFor(pathname: string): string {
  if (
    pathname === "/dashboard/admin" ||
    pathname.startsWith("/dashboard/admin/") ||
    pathname === "/dashboard/collaborateur" ||
    pathname.startsWith("/dashboard/collaborateur/")
  ) {
    return "/connexion-admin"
  }
  return "/connexion"
}

/**
 * Chemins du dashboard vendeur nécessitant un abonnement actif.
 *
 * RÈGLE FONDAMENTALE : l'abonnement ne conditionne que les FONCTIONNALITÉS
 * métier (points de vente, disponibilités, réservations, recherches,
 * historique, notifications). Les pages de compte — Abonnement, Mon profil,
 * Paramètres — restent accessibles à tout vendeur AUTHENTIFIÉ, même sans
 * abonnement : l'absence d'abonnement n'est jamais une session expirée.
 */
const VENDOR_DASHBOARD_PATHS = [
  "/dashboard/vendeur",
  "/dashboard/depot",
] as const

/**
 * Pages de compte vendeur : protégées par l'authentification uniquement
 * (`requireVendor()` dans le layout), JAMAIS par l'abonnement. Elles sont
 * exclues de `isVendorDashboardPath` malgré le préfixe `/dashboard/vendeur`.
 */
const VENDOR_ACCOUNT_PATHS = [
  "/dashboard/vendeur/abonnement",
  "/dashboard/vendeur/profil",
  "/dashboard/vendeur/parametres",
] as const

/** Chemins de paiement publics ne nécessitant pas d'authentification. */
const PUBLIC_PAYMENT_PATHS = [
  "/paiement/abonnement",
  "/paiement/succes",
  "/paiement/echec",
] as const

/**
 * Vrai si `pathname` est exactement `prefix` ou un sous-chemin
 * (`prefix/...`). Évite qu `/dashboard/vendeur-xxx` ou `/dashboard/vendeur2`
 * soit traité comme `/dashboard/vendeur`.
 */
function matchesPathPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/** Vrai si le chemin est une page de compte vendeur (auth seule). */
function isVendorAccountPath(pathname: string): boolean {
  return VENDOR_ACCOUNT_PATHS.some((p) => matchesPathPrefix(pathname, p))
}

/** Vérifie si le chemin correspond au dashboard vendeur ou dépôt
 *  (fonctionnalités soumises à l'abonnement), HORS pages de compte. */
function isVendorDashboardPath(pathname: string): boolean {
  if (isVendorAccountPath(pathname)) return false
  return VENDOR_DASHBOARD_PATHS.some((p) => matchesPathPrefix(pathname, p))
}

/** Vérifie si le chemin est un chemin de paiement public. */
function isPublicPaymentPath(pathname: string): boolean {
  return PUBLIC_PAYMENT_PATHS.some((p) => pathname.startsWith(p))
}

/** Timeout court par tentative pour respecter le budget Vercel (10s total). */
async function withTimeoutPerAttempt<T>(
  operation: () => Promise<T>,
  ms: number
): Promise<T> {
  return Promise.race([
    operation(),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout après ${ms}ms`)), ms)
    ),
  ])
}

// ============================================================================
// CSRF protection — validation d'origine pour les routes API mutatives
// ============================================================================

/**
 * Origines autorisées pour les requêtes mutatives sur l'API.
 * Liste cohérente avec `trustedOrigins` de Better Auth (lib/auth.ts).
 * L'origine de la requête courante (req.nextUrl.origin) est toujours
 * implicitement autorisée.
 */
const CSRF_TRUSTED_ORIGINS = [
  "https://gazpoints.com",
  "https://www.gazpoints.com",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
].filter(Boolean)

const configuredAuthUrl =
  optionalEnv("BETTER_AUTH_URL") ?? optionalEnv("NEXT_PUBLIC_SITE_URL")
if (
  configuredAuthUrl &&
  !CSRF_TRUSTED_ORIGINS.includes(configuredAuthUrl.replace(/\/+$/, ""))
) {
  CSRF_TRUSTED_ORIGINS.push(configuredAuthUrl.replace(/\/+$/, ""))
}

/**
 * Routes API exemptées de la protection CSRF : les routes Better Auth
 * gèrent leur propre sécurité via trustedOrigins.
 */
function isCsrfExemptApi(pathname: string): boolean {
  return pathname.startsWith("/api/auth/")
}

/**
 * Vrai si la méthode HTTP est une mutation.
 */
function isMutatingMethod(method: string): boolean {
  return ["POST", "PATCH", "PUT", "DELETE"].includes(method)
}

/**
 * Vrai si une origine est dans la liste des origines de confiance.
 * Une origine absente (null) est autorisée : cela correspond à une
 * requête serveur-à-serveur ou à un client sans navigateur.
 */
function isOriginTrusted(origin: string | null): boolean {
  if (!origin) return true
  try {
    const url = new URL(origin)
    return CSRF_TRUSTED_ORIGINS.includes(url.origin)
  } catch {
    return false
  }
}

/**
 * Vérifie le token CSRF par validation d'origine pour une requête
 * mutative sur une route API métier.
 * Retourne une réponse 403 si l'origine est non autorisée, null sinon.
 */
function checkOriginCsrf(req: NextRequest): NextResponse | null {
  if (!isMutatingMethod(req.method)) return null
  if (!req.nextUrl.pathname.startsWith("/api/")) return null
  if (isCsrfExemptApi(req.nextUrl.pathname)) return null

  const origin = req.headers.get("origin")
  const referer = req.headers.get("referer")

  // Si une origine est explicite et non autorisée → rejeter.
  if (origin && !isOriginTrusted(origin)) {
    return NextResponse.json(
      { error: "Origin non autorisée" },
      { status: 403 }
    )
  }
  // Si pas d'origine mais un référent non autorisé → rejeter.
  if (!origin && referer && !isOriginTrusted(referer)) {
    return NextResponse.json(
      { error: "Référent non autorisé" },
      { status: 403 }
    )
  }

  return null
}

/**
 * Vérifie l'accès vendeur (abonnement payant OU accès promotionnel) avec
 * retry transitoire, sans cache.
 *
 * La décision elle-même vient de `resolveVendorSubscriptionDisplay`, la
 * même fonction pure que `checkVendorAccess` (lib/vendor-access.ts)
 * utilise côté serveur : payant actif et promo actif produisent
 * exactement les mêmes droits, les dates de début et de fin réelles des
 * deux périodes sont respectées, et un accès expiré n'est jamais
 * prolongé. L'ancienne vérification manuelle du proxy divergeait sur
 * trois points : elle ignorait la date de début de période, ne lisait que
 * la promo « active » la plus proche de l'expiration (une promo encore
 * valide mais plus longue pouvait être masquée par une promo échue), et
 * mettait les accès valides en cache 30 s.
 */
async function checkVendorAccess(
  vendorId: string
): Promise<VendorAccessResult> {
  const now = new Date()

  // Récupérer l'abonnement payant et l'historique promo en parallèle,
  // mêmes lectures que la vérification centrale serveur.
  const [subRows, promoRows] = await Promise.all([
    withTransientRetry(async () =>
      withTimeoutPerAttempt(
        () =>
          db
            .select({
              status: vendorSubscription.status,
              currentPeriodStart: vendorSubscription.currentPeriodStart,
              currentPeriodEnd: vendorSubscription.currentPeriodEnd,
              lastPaymentAt: vendorSubscription.lastPaymentAt,
            })
            .from(vendorSubscription)
            .where(eq(vendorSubscription.vendorId, vendorId))
            .limit(1),
        3000
      ),
      { attempts: 3, delayMs: 250 }
    ),
    withTransientRetry(async () =>
      withTimeoutPerAttempt(
        () =>
          db
            .select({
              status: vendorPromoAccess.status,
              periodStart: vendorPromoAccess.periodStart,
              periodEnd: vendorPromoAccess.periodEnd,
            })
            .from(vendorPromoAccess)
            .where(eq(vendorPromoAccess.vendorId, vendorId))
            .orderBy(desc(vendorPromoAccess.periodEnd))
            .limit(50),
        3000
      ),
      { attempts: 3, delayMs: 250 }
    ),
  ])

  const subscription = subRows[0] ?? null
  const display = resolveVendorSubscriptionDisplay({
    subscription,
    promos: promoRows,
    now,
  })

  const subscriptionStatus = (subscription?.status ??
    "missing") as VendorAccessResult["subscriptionStatus"]

  if (display.hasAccess) {
    return {
      hasAccess: true,
      source: display.accessSource === "promo" ? "promo" : "subscription",
      subscriptionStatus,
      subscriptionEndDate: display.subscriptionEndDate,
      promoEndDate: display.promoEndDate,
    }
  }

  let reason: NonNullable<VendorAccessResult["reason"]> = "missing"
  if (display.kind === "promo_expired") {
    reason = promoRows.some((promo) => promo.status === "revoked")
      ? "revoked"
      : "expired"
  } else if (subscription || promoRows.length > 0) {
    reason = "expired"
  }

  return {
    hasAccess: false,
    source: "none",
    subscriptionStatus,
    subscriptionEndDate: display.subscriptionEndDate,
    promoEndDate: display.promoEndDate,
    reason,
  }
}

/**
 * Détermine si la requête provient d'un environnement de développement
 * local (localhost / 127.0.0.1, port 3000, NODE_ENV=development).
 *
 * Dans ce cas, la redirection SEO doit être neutralisée pour permettre
 * l'accès en HTTP sur localhost:3000 :
 * - on autorise HTTP (pas de forçage HTTPS) ;
 * - on n'impose pas le sous-domaine www ;
 * - on conserve le port 3000 ;
 * - on ne redirige pas vers le domaine de production.
 *
 * Toutes les autres responsabilités du proxy (authentification, protection
 * des dashboards, abonnements, CSRF…) restent opérationnelles.
 */
function isLocalDevelopment(req: NextRequest): boolean {
  if (process.env.NODE_ENV !== "development") {
    return false
  }
  const host = req.headers.get("host") || ""
  const hostname = host.split(":")[0]
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1"
  )
}

/**
 * Redirection SEO : force HTTPS et le sous-domaine www.
 * Garantit que tout le trafic arrive sur https://www.gazpoints.com.
 *
 * Migré depuis middleware.ts (supprimé car Next.js 16 ne permet qu'un
 * seul fichier de traitement des requêtes : proxy.ts).
 *
 * Retourne une réponse de redirection si nécessaire, null sinon.
 * Les routes /api/ et /auth/ sont exclues (gérées par Better Auth).
 *
 * En développement local, la redirection SEO est neutralisée (voir
 * `isLocalDevelopment`) : le proxy ne redirige plus vers HTTPS ni vers
 * www.gazpoints.com sur localhost.
 */
function redirectToCanonical(req: NextRequest): NextResponse | null {
  // En développement local, neutraliser la redirection SEO pour laisser
  // tourner le site en HTTP sur localhost:3000 sans www.
  if (isLocalDevelopment(req)) {
    return null
  }

  const { pathname } = req.nextUrl

  // Les routes API et auth ne sont pas concernées par la redirection SEO.
  if (pathname.startsWith("/api/") || pathname.startsWith("/auth/")) {
    return null
  }

  const host = req.headers.get("host") || ""
  const isHttps = req.nextUrl.protocol === "https:"
  const isWww = host.startsWith("www.")

  // Déterminer l'hôte cible : www.gazpoints.com
  let targetHost = host
  if (!isWww) {
    if (host === "gazpoints.com" || host === "gazpoints.com:3000") {
      targetHost = "www.gazpoints.com"
    }
  }

  const needsHttpsRedirect = !isHttps
  const needsWwwRedirect = !isWww && (host === "gazpoints.com" || host === "gazpoints.com:3000")

  if (needsHttpsRedirect || needsWwwRedirect) {
    const url = req.nextUrl.clone()
    url.protocol = "https:"
    url.host = targetHost
    // Supprimer le port si présent (ex: :3000) en production
    if (url.port === "3000") {
      url.port = ""
    }
    return NextResponse.redirect(url, 301)
  }

  return null
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Redirection SEO : forcer HTTPS et www.gazpoints.com sur toutes les pages publiques.
  const canonicalRedirect = redirectToCanonical(req)
  if (canonicalRedirect) {
    return canonicalRedirect
  }

  // Laisser passer les chemins de paiement publics sans authentification
  if (isPublicPaymentPath(pathname)) {
    return NextResponse.next()
  }

  // Protection CSRF pour les requêtes mutatives sur les routes API métier.
  // Les routes /api/auth/* sont exemptées (gérées par Better Auth).
  if (pathname.startsWith("/api/")) {
    const csrfError = checkOriginCsrf(req)
    if (csrfError) {
      return csrfError
    }
  }

  const isAuthPage =
    pathname === "/connexion" || pathname === "/connexion-admin"
  const isRegisterPage =
    pathname === "/inscription" || pathname.startsWith("/inscription/")
  const isDashboardPath =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/")
  const isResultsPath = pathname === CLIENT_RESULTS_PATH
  const isResultsPathCanonical = pathname === CLIENT_RESULTS_PATH
  const isDashboardResultsPath =
    pathname.startsWith("/dashboard/") && pathname.includes("/resultats-recherche")
  const isTemporaryPasswordPage = pathname === "/mot-de-passe-temporaire"

  const access = await getAuthenticatedAccountAccess(req.headers)

  if (access.status === "ready" && access.role && access.redirectTo) {
    const mustChangePassword =
      access.account?.mustChangePassword === true

    if (access.role === "collaborateur" && mustChangePassword) {
      if (isTemporaryPasswordPage) {
        return NextResponse.next()
      }
      return redirectTo(req, "/mot-de-passe-temporaire")
    }

    if (isTemporaryPasswordPage) {
      return redirectTo(req, access.redirectTo)
    }

    if (isAuthPage || isRegisterPage) {
      return redirectTo(req, access.redirectTo)
    }

    if (isDashboardPath) {
      const decision = resolveDashboardAccess(
        pathname,
        access.role,
        mustChangePassword
      )
      if (!decision.allowed && decision.redirectTo) {
        return redirectTo(req, decision.redirectTo)
      }
    }

    // Gestion de la page de résultats canonique : seuls les clients
    // authentifiés peuvent y accéder directement ; les autres rôles sont
    // redirigés vers leur propre dashboard de résultats.
    if (isResultsPathCanonical) {
      const decision = resolveClientResultsAccess(access.role)
      if (!decision.allowed && decision.redirectTo) {
        return redirectTo(req, decision.redirectTo)
      }
    }

    // Vérification d'accès pour les routes dashboard vendeur/dépôt
    // (abonnement payant OU accès promotionnel).
    //
    // Les pages de compte (Abonnement, Mon profil, Paramètres) ne figurent pas
    // dans VENDOR_DASHBOARD_PATHS : elles ne dépendent que de
    // l'authentification, jamais de l'abonnement.
    if (
      access.role === "vendor" &&
      isVendorDashboardPath(pathname)
    ) {
      try {
        const { hasAccess, source, reason } = await checkVendorAccess(
          access.account!.id
        )
        if (!hasAccess) {
          const url = new URL("/dashboard/vendeur/abonnement", req.url)
          // Include source info for better UX
          url.searchParams.set("reason", reason ?? "missing")
          if (source === "promo") url.searchParams.set("promo", "1")
          return NextResponse.redirect(url)
        }
      } catch (err) {
        // La vérification d'abonnement a échoué (DB indisponible) : on
        // restreint (fail-closed) au lieu de renvoyer une erreur 500 ou de
        // déconnecter. La session de l'utilisateur reste intacte.
        console.error("[proxy] vérification abonnement impossible:", err)
        const url = new URL("/dashboard/vendeur/abonnement", req.url)
        url.searchParams.set("reason", "missing")
        return NextResponse.redirect(url)
      }
    }

    return NextResponse.next()
  }

  if (access.status === "unauthenticated") {
    if (isDashboardPath) {
      return redirectToLoginFrom(req, loginPathFor(pathname))
    }
    // Rediriger vers connexion pour les deux types de routes résultats
    if (isResultsPathCanonical || pathname.startsWith("/dashboard/") && pathname.includes("/resultats-recherche")) {
      return redirectToLoginFrom(req)
    }
    if (isTemporaryPasswordPage) {
      return redirectTo(req, "/connexion-admin")
    }
    return NextResponse.next()
  }

  // `session_error` signifie « la session n'a PAS PU ÊTRE VÉRIFIÉE » (timeout
  // ou erreur transitoire Neon), pas « la session est absente ». Rediriger
  // vers /connexion dans ce cas déconnectait un vendeur connecté à chaque
  // blip réseau : c'est exactement la déconnexion involontraire à corriger.
  // On laisse la route demandée faire elle-même la vérification
  // (requireVendor()/requireAdmin()/getProUser()…) : une session réellement
  // absente reste bloquée, une session valide n'est pas détruite.
  if (access.status === "session_error") {
    console.warn(
      "[proxy] session non vérifiable (transitoire) — passage sans décision d'authentification:",
      pathname
    )
    return NextResponse.next()
  }

  const errorCode =
    ACCOUNT_ACCESS_ERROR_CODES[access.status] ?? "session_error"
  if (isDashboardPath || isResultsPath || isTemporaryPasswordPage) {
    const loginPath = loginPathFor(pathname)
    const loginUrl = new URL(loginPath, req.url)
    loginUrl.searchParams.set("error", errorCode)
    if (loginPath === "/connexion") {
      loginUrl.searchParams.set(
        "redirect",
        `${req.nextUrl.pathname}${req.nextUrl.search}`
      )
    }
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Intercepte toutes les requêtes sauf les assets statiques Next.js,
     * l'icône, les fichiers image et les ressources _next.
     *
     * Couvre :
     * - les pages publiques (redirection SEO www/HTTPS)
     * - les routes d'authentification (/connexion, /inscription, etc.)
     * - les routes dashboard (/dashboard/:path*)
     * - les routes de résultats (/resultats-recherche)
     * - les routes de paiement (/paiement/*)
     * - les routes API (/api/:path*) pour la protection CSRF
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}