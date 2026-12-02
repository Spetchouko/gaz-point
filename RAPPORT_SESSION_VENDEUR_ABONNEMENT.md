# RAPPORT — STABILITÉ DE SESSION DASHBOARD VENDEUR (auth ≠ abonnement)

**Projet** : GazPoints (Next.js 16 + React 19 + Better Auth + Neon + Drizzle)
**Date** : 2 décembre 2026
**Objectif** : un vendeur SANS abonnement actif ne doit jamais être déconnecté
involontairement ; seul un clic sur « Déconnexion » termine la session.

---

## 1. CAUSE

Deux causes indépendantes provoquaient la déconnexion involontaire :

### Cause A — Le proxy confondait « sans abonnement » et « sans session »
`proxy.ts` (middleware Next 16) incluait **toutes** les rubriques vendeur dans
`VENDOR_DASHBOARD_PATHS`, y compris les pages de compte :

- `/dashboard/vendeur/abonnement`
- `/dashboard/vendeur/profil`
- `/dashboard/vendeur/parametres`

Résultat : un vendeur connecté mais sans abonnement était redirigé vers
`/dashboard/vendeur/abonnement?reason=missing` **depuis sa propre page
d'abonnement, son profil et ses paramètres** — boucle perçue comme une
« déconnexion » par l'utilisateur, puisqu'il ne pouvait plus atteindre ses
rubriques de compte.

De plus, la comparaison de chemins se faisait par `startsWith` simple, et la
vérification d'abonnement n'était pas isolée : une erreur transitoire de Neon
dans `checkVendorAccess()` faisait échouer tout le bloc sans garde-fou.

### Cause B — Une erreur transitoire était traitée comme une session absente
Dans `lib/session.ts`, `getCurrentUser()` retournait `null` (→
`redirect("/connexion")`) dès que `auth.api.getSession()` échouait (timeout 3 s,
`fetch failed` Neon, coupure HTTP). Or une erreur de lecture **n'est pas** une
preuve d'absence de session : c'était exactement la déconnexion involontaire au
moindre blip réseau.

---

## 2. CORRECTIONS APPLIQUÉES

| Fichier | Correction |
|---|---|
| `proxy.ts` | Séparation `VENDOR_DASHBOARD_PATHS` (fonctionnalités métier soumises à l'abonnement) / `VENDOR_ACCOUNT_PATHS` (Abonnement, Profil, Paramètres → **auth seule**). Frontière de chemin explicite (`matchesPathPrefix`) pour éviter les faux positifs de `startsWith`. Garde-fou `try/catch` sur `checkVendorAccess()` : en cas d'indisponibilité DB, redirection vers la page abonnement **sans détruire la session** (fail-closed). Statut `session_error` : passage sans décision d'authentification au lieu de rediriger vers `/connexion`. |
| `lib/session.ts` | `getCurrentUser()` : 1 relance transitoire (`withTransientRetry`, timeout 3 s, `retryOnTimeout: true`). Si un cookie de session est présent mais que la lecture échoue, l'erreur est **remontée** (page « réessayez », session intacte) au lieu de retourner `null` → plus de `redirect("/connexion")` intempestif. Sans cookie : `null` (comportement normal). |
| `lib/transient-retry.ts` | Ajout de l'option `retryOnTimeout` + détection `isTimeoutError()`. Les redirections `NEXT_REDIRECT` restent non retentées. |
| `app/dashboard/vendeur/layout.tsx` | Requêtes abonnement/promo enveloppées dans `withTransientRetry` + `try/catch` : une panne Neon n'échoue plus le rendu de la page (le proxy reste le point de contrôle réel). |
| `app/paiement/{abonnement,echec,succes}/page.tsx` | `useSearchParams()` enveloppé dans une frontière `<Suspense>` (erreur de prerender Next 16). |
| `app/api/depot/create/route.ts` | Typage `sql.join(... as SQLChunk[])` (erreur TS2345 préexistante). |
| `app/api/vendor/subscription/initiate/route.ts` | `currentUser.phoneNumber ?? null` (erreur TS2345 préexistante). |
| `app/api/vendor/subscription/status/route.ts` | Serrage explicite du type `status` (erreur TS2322 préexistante). |

**Non modifié** : règles commerciales (5 000 FCFA / 30 jours), Better Auth,
données Neon, comptes existants, dashboards client/admin, protections
d'authentification.

---

## 3. VÉRIFICATIONS (8 scénarios)

Script d'audit temporaire (`scripts/_audit_vendor_session.ts`, créé pour le test,
**supprimé ensuite**) : compte vendeur éphémère créé puis supprimé (`finally`),
session Better Auth réelle contre le serveur dev, puis observations HTTP.

| # | Scénario | Résultat |
|---|---|---|
| 1 | Vendeur sans abonnement reste connecté | ✅ `/api/user/me` → 200 après toute la navigation |
| 2 | Clic « Abonnement » | ✅ 200, aucune déconnexion |
| 3 | Clic « Mon profil » | ✅ 200, aucune déconnexion |
| 4 | Clic « Paramètres » | ✅ 200, aucune déconnexion |
| 5 | Recharge de page (refresh) | ✅ Abonnement/Profil/Paramètres → 200 |
| 6 | Navigation entre pages autorisées | ✅ 12/12 rubriques sans redirection `/connexion` |
| 7 | Fonctionnalité réservée aux abonnés | ✅ 307 → `/dashboard/vendeur/abonnement?reason=missing` (restriction, session préservée : `/api/user/me` → 200) |
| 8 | Déconnexion volontaire | ✅ `POST /api/auth/sign-out` → 200, puis `/api/user/me` → 401 et `/dashboard/vendeur` → 307 `/connexion` |

---

## 4. BUILD

```
pnpm build (WSL Ubuntu-24.04, Node v20.20.2)
✓ Compiled successfully
✓ Finished TypeScript
✓ Generating static pages (101/101)
✓ Next.js 16.3.7 — build vert
```

3 erreurs TypeScript préexistantes et 1 erreur de prerender `useSearchParams()`
ont été corrigées au passage (cf. tableau §2) — aucune autre erreur introduite.

---

## 5. CONTEXTE

- Scripts temporaires d'audit supprimés (`scripts/_audit_*.ts|mjs|cjs`,
  `_audit_*.sh|log`).
- Aucun compte de test résiduel (nettoyage `finally` + suppression SQL).
- Serveur dev arrêté après les tests.
- Rapports antérieurs : `RAPPORT_CORRECTION_SESSION_VENDEUR.md` (30 nov. 2026,
  effet client du layout dashboard), `RAPPORT_AUDIT_ABONNEMENT_VENDEUR.md`.
