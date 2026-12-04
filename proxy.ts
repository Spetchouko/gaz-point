import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { getAuthenticatedAccountAccess } from "@/lib/auth-access"
import { db } from "@/db"
import { vendorSubscription, vendorPromoAccess } from "@/db/schema"
import { eq, and } from "drizzle-orm"
import {
  ACCOUNT_ACCESS_ERROR_CODES,
  CLIENT_RESULTS_PATH,
  RESULTS_PATH,
  resolveDashboardAccess,
  resolveClientResultsAccess,
} from "@/lib/auth-routing"
import { withTransientRetry } from "@/lib/transient-retry"

/** Résultat de vérification d'accès vendeur. */
type VendorAccessResult = {
  hasAccess: boolean
  source: "subscription" | "promo" | "none"
  subscriptionStatus?: "active" | "inactive" | "past_due" | "cancelled" | "missing"
  subscriptionEndDate?: string | null
  promoEndDate?: string | null
  reason?: "expired" | "missing" | "revoked"
}

/** Cache simple en mémoire pour éviter les requêtes répétées à Neon.
 * TTL court (30s) pour équilibrer performance et fraîcheur des données.
 * Ne met en cache que les résultats valides (pas d'erreurs transitoires). */
const vendorAccessCache = new Map<string, { result: VendorAccessResult; expiresAt: number }>()
const CACHE_TTL_MS = 30_000 // 30 secondes

function getCachedVendorAccess(vendorId: string): VendorAccessResult | null {
  const cached = vendorAccessCache.get(vendorId)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result
  }
  if (cached) vendorAccessCache.delete(vendorId)
  return null
}

function setCachedVendorAccess(vendorId: string, result: VendorAccessResult): void {
  vendorAccessCache.set(vendorId, { result, expiresAt: Date.now() + CACHE_TTL_MS })
}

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

/** Vérifie l'accès vendeur (abonnement payant OU accès promo) avec retry transitoire et cache court. */
async function checkVendorAccess(
  vendorId: string
): Promise<VendorAccessResult> {
  // Vérifier le cache d'abord
  const cached = getCachedVendorAccess(vendorId)
  if (cached) return cached

  const now = new Date()

  // Récupérer l'abonnement payant et l'accès promo en parallèle
  const [sub, promo] = await Promise.all([
    withTransientRetry(async () =>
      withTimeoutPerAttempt(
        () =>
          db
            .select()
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
            .select()
            .from(vendorPromoAccess)
            .where(
              and(
                eq(vendorPromoAccess.vendorId, vendorId),
                eq(vendorPromoAccess.status, "active")
              )
            )
            .orderBy(vendorPromoAccess.periodEnd) // earliest expiry first
            .limit(1),
        3000
      ),
      { attempts: 3, delayMs: 250 }
    ),
  ])

  // Vérifier abonnement payant
  const subscription = sub[0]
  const subPeriodEnd = subscription?.currentPeriodEnd ? new Date(subscription.currentPeriodEnd) : null
  const subActive = subscription?.status === "active" && subPeriodEnd && subPeriodEnd > now
  const subStatus = subscription?.status ?? "missing"
  const subEndDate = subscription?.currentPeriodEnd?.toISOString() ?? null
  const subReason = subscription ? (subActive ? undefined : "expired") : "missing"

  // Vérifier accès promo
  const promoAccess = promo[0]
  const promoPeriodEnd = promoAccess?.periodEnd ? new Date(promoAccess.periodEnd) : null
  const promoActive = promoAccess && promoPeriodEnd && promoPeriodEnd > now
  const promoEndDate = promoAccess?.periodEnd?.toISOString() ?? null

  // Déterminer l'accès final
  let result: VendorAccessResult

  if (subActive) {
    // Abonnement payant actif = accès garanti
    result = {
      hasAccess: true,
      source: "subscription",
      subscriptionStatus: subStatus as VendorAccessResult["subscriptionStatus"],
      subscriptionEndDate: subEndDate,
      promoEndDate: promoActive ? promoEndDate : null,
    }
  } else if (promoActive) {
    // Accès promo actif = accès garanti
    result = {
      hasAccess: true,
      source: "promo",
      subscriptionStatus: subStatus as VendorAccessResult["subscriptionStatus"],
      subscriptionEndDate: subEndDate,
      promoEndDate: promoEndDate,
    }
  } else {
    // Aucun accès valide
    let reason: VendorAccessResult["reason"] = "missing"
    if (subscription) reason = "expired"
    else if (promoAccess) reason = "revoked" // promo exists but expired or revoked
    
    result = {
      hasAccess: false,
      source: "none",
      subscriptionStatus: subStatus as VendorAccessResult["subscriptionStatus"],
      subscriptionEndDate: subEndDate,
      promoEndDate: promoEndDate,
      reason,
    }
  }

  // Mettre en cache seulement les accès VALIDES. Un refus doit rester frais :
  // dès qu'un paiement est confirmé côté serveur, la requête suivante vers le
  // dashboard doit être autorisée immédiatement — sans attendre l'expiration du
  // cache ni une reconnexion du vendeur.
  if (result.hasAccess) {
    setCachedVendorAccess(vendorId, result)
  }
  return result
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Laisser passer les chemins de paiement publics sans authentification
  if (isPublicPaymentPath(pathname)) {
    return NextResponse.next()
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
    "/resultats-recherche",
    "/dashboard/:path*",
    "/connexion",
    "/connexion-admin",
    "/inscription/:path*",
    "/mot-de-passe-temporaire",
    "/paiement/abonnement",
    "/paiement/succes",
    "/paiement/echec",
  ],
}