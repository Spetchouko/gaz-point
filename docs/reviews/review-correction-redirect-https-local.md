# Review: Correction redirection HTTPS forcée en local (GazPoints)

## Summary
Approuvé pour l'environnement de développement local. La redirection SEO (forçage HTTPS + www.gazpoints.com) est neutralisée en local sur `localhost:3000` tout en étant intégralement préservée en production. Le mode `pnpm dev` fonctionne désormais (accès HTTP 200, pas de redirection vers HTTPS ni vers gazpoints.com).

## Findings

### Critical
- Aucun.

### High
- Aucun.

### Medium
- `pnpm build` échoue lors du prerendering statique sur certaines pages (`/politique-confidentialite`, `/dashboard/historique`, `/_global-error`) avec `TypeError: Cannot read properties of null (reading 'useContext')` à `app/layout-client.tsx:15` (`usePathname()` retourne `null` hors routeur durant le SSG). **Erreur préexistante, non liée à cette correction** (aucun des fichiers modifiés n'est `layout-client.tsx` ni une page). Le mode de développement (`pnpm dev`) fonctionne correctement.

### Low
- Aucun.

## Checklist
- [x] TypeScript clean (`tsc --noEmit` : EXIT 0)
- [x] ESLint clean (EXIT 0 ; les erreurs affichées portent uniquement sur des fichiers outils préexistants `.js`/`.cjs`/`scripts/` et des modals existants, aucune dans `proxy.ts`)
- [x] Tests manuels passés (voir ci-dessous)
- [ ] Build : erreur de prerendering préexistante (non bloquante pour le dev, non liée à la correction)
- [ ] Documentation : ce rapport

## Fichiers modifiés

### 1. `proxy.ts` (correction principale)
- Ajout de la fonction `isLocalDevelopment(req)` : retourne `true` lorsque `process.env.NODE_ENV === "development"` **et** que l'hôte est `localhost`, `127.0.0.1` ou `::1`.
- `redirectToCanonical()` retourne désormais `null` immédiatement en développement local, neutralisant ainsi la redirection SEO (plus de forçage HTTPS, plus d'imposition du sous-domaine `www`, port `3000` conservé, aucune redirection vers `gazpoints.com`).
- En production (`NODE_ENV !== "development"` ou hôte non-localhost), la logique de redirection SEO est **intégralement préservée inchangée** (HTTPS + `https://www.gazpoints.com`).
- Toutes les autres responsabilités du proxy restent opérationnelles : authentification, protection des dashboards, vérification des abonnements vendeurs, CSRF, routes `/api/` et `/auth/` exclues de la redirection SEO.

### 2. `.env.local` (configuration locale)
- `NEXT_PUBLIC_SITE_URL` : `https://gazpoints.com` → `http://localhost:3000` (cohérence avec l'environnement local ; cette variable alimente les URL publiques/auth dans `lib/auth-client.ts`, `lib/email.ts`, `lib/site.ts`).
- `BETTER_AUTH_URL` : déjà sur `http://localhost:3000` (inchangé, correct).
- Aucune variable supprimée, aucun secret affiché, aucune variable de connexion Neon ou clé d'authentification modifiée, config production (`.env`) intacte.

### Non modifié (examiné, aucun changement nécessaire)
- `next.config.ts` (ligne 11) : `protocol: "https"` se trouve uniquement dans `images.remotePatterns` pour `www.svgrepo.com` ; il n'a aucun lien avec les URLs locales.
- `.env` (production) : inchangé.

## Tests effectués (serveur `pnpm dev` sur http://localhost:3000)

| Test | Résultat |
|------|----------|
| `curl -I http://localhost:3000` | HTTP 200, aucun header `Location` (pas de redirection HTTPS/www) |
| Page d'accueil `/` | HTTP 200 |
| `/connexion` | HTTP 200 |
| `/inscription` | HTTP 200 |
| `/dashboard` (non authentifié) | HTTP 307 → `Location: /connexion` (redirection **locale**, protection proxy opérationnelle) |
| `/dashboard/vendeur` (non authentifié) | HTTP 307 → `Location: /connexion` (protection opérationnelle) |
| Redirection vers `gazpoints.com` ou `https:` en local | Aucune (neutralisée) |

## Risques restants
- L'erreur de build statique (`usePathname() null` en prerendering) est préexistante et indépendante de cette correction. Elle n'affecte pas le mode de développement.
