# Review: Déblocage complet du dashboard vendeur en accès promotionnel

## Summary
Approve. Cause racine trouvée et corrigée : les pages dépôt (Mes points de vente, Mes disponibilités, Mes réservations, Mes services) étaient enveloppées par le shell client du layout racine, rendu sans aucune information d'accès. La sidebar verrouillait donc toutes les entrées soumises à l'abonnement sur ces pages, même en accès promotionnel actif, alors que la Vue d'ensemble (layout vendeur dédié, alimenté par la vérification centrale) était débloquée. Aucune page promotionnelle n'a été créée : les pages existantes sont débloquées par la même source centrale (`checkVendorAccess` / `resolveVendorSubscriptionDisplay`), où `promo_active` et `paid_active` donnent exactement les mêmes droits. Aucun commit effectué.

## Cause racine (prouvée par lecture du code)
- `app/dashboard/depot/layout.tsx` ne faisait que `requireVendor()` puis retournait les enfants nus.
- `app/dashboard/layout.tsx` (client) rendait alors le `DashboardShell` vendeur pour `/dashboard/depot/*` SANS `subscriptionDisplay`, `subscriptionStatus`, `promoStatus` ni `accessSource` : `hasAccess` valait donc toujours `false` sur ces pages, payant actif comme promo active.
- Le proxy avait sa propre copie de la vérification d'accès, divergente de la centrale : dates de début de période ignorées, seule la promo « active » à l'échéance la plus proche lue (une promo valide plus longue pouvait être masquée par une promo échue), et accès valides mis en cache mémoire 30 s (attribution/expiration non répercutées immédiatement).
- Trois APIs purement vendeur (vérification, scan et confirmation de retrait de réservation) ne vérifiaient que le rôle, pas l'accès : un vendeur sans accès pouvait les appeler directement.

## Correctif (minimal, une seule source de vérité)
- `lib/vendor-access.ts` : nouveau helper central `getVendorShellAccessProps(vendeurId, label)` qui dérive les props du shell de la situation réelle résolue (`display.kind`), avec retry transitoire et repli `unknown` sur erreur de lecture. Promo active et payant actif y produisent les mêmes props d'ouverture (seule la source affichée diffère).
- `app/dashboard/depot/layout.tsx` : devient une coquille dédiée serveur comme le layout vendeur (requireVendor + helper central + DashboardShell). `app/dashboard/layout.tsx` traite `/dashboard/depot` comme route à coquille dédiée et ne rend plus le shell client sans droits pour le dépôt.
- Refactorisation des layouts vendeur, `(vendor)` et avis sur le même helper (les dérivations manuelles dupliquées disparues).
- `app/_components/dashboard/dashboard-shell.tsx` + `lib/use-vendor-access.ts` : le shell vendeur rafraîchit dynamiquement la situation réelle via le hook existant (statut serveur `no-store`, toutes les 30 s). L'attribution d'un accès promotionnel débloque les cadenas sans reconnexion ni rechargement ; son expiration les rétablit. En erreur transitoire du hook, le shell retombe sur la situation serveur du layout (aucun verrouillage sur blip réseau). Le hook n'est sollicité que pour le rôle vendeur.
- `proxy.ts` : la vérification d'accès utilise désormais `resolveVendorSubscriptionDisplay` (fonction pure déjà utilisée par la centrale) sur les mêmes lectures (historique promo trié par fin décroissante, limite 50). Cache mémoire supprimé. Pages de compte (abonnement, profil, paramètres) toujours hors restriction.
- Gardes API alignées sur `hasVendorAccess` (payant OU promo, contrôle de propriété inchangé) : `POST /api/reservation/verify`, `/collect`, `/scan` ; périmètre vendeur de `/api/reservation/bulk-delete` (périmètre client inchangé) ; PATCH/DELETE `/api/reservation/[id]` uniquement quand l'appelant agit en tant que vendeur du point (client propriétaire et admin inchangés).
- `__tests__/vendor-promo-full-access-tests.ts` (nouveau, 40 tests, rouge avant correctif : 20 échecs) + script `test:vendor-promo-full-access` intégré à `pnpm test`. Deux assertions structurelles de `vendor-subscription-display-tests.ts` mises à jour vers l'implémentation centralisée (affichage effectif, helper), sans affaiblissement du contrôle du statut inconnu.

## Findings
### Critical
- Aucun.

### High
- Aucun.

### Medium
- Pas de vérification navigateur avec de vraies sessions payant/promo/expiré dans cet environnement : scénarios couverts par les tests de résolution pure (les cinq situations, dont promo programmée dans le futur et promo expirée jamais prolongée) et par les tests structurels de chaque couche (layouts, shell, hook, proxy, APIs, navigation inchangée). À confirmer manuellement avec un compte vendeur en accès promotionnel : accès direct aux URL dépôt, actualisation, et retour des cadenas après expiration.
- Le dossier existant `(vendor` / `)` sous `app/dashboard` est conservé tel quel (segments littéraux préexistants, sans rapport avec ce correctif) ; son layout a seulement été aligné sur le helper central.
- Endpoints partagés client/vendeur non restreints par l'abonnement (ex. notifications, détail générique d'une réservation) : ils restent protégés par l'authentification et les contrôles de propriété existants ; les pages du dashboard, elles, sont bloquées par le proxy et les layouts.

### Low
- Warnings ESLint préexistants inchangés sur les fichiers touchés (imports/variables inutilisés dans proxy.ts, reservation/[id], collect) : 0 erreur.
- Le shell continue d'afficher le badge de compte à rebours uniquement pour l'abonnement payant actif (comportement antérieur de la Vue d'ensemble, inchangé) ; le message promotionnel reste affiché comme avant.

## Checklist
- [x] TypeScript clean sur les fichiers touchés (tsc filtré : aucune erreur ; échecs globaux préexistants hors périmètre inchangés)
- [x] ESLint : 0 erreur sur les fichiers touchés (5 warnings préexistants)
- [x] Tests pass : vendor-promo-full-access 40/40 ; vendor-subscription-display 75/75 ; vendor-reservations-bulk-delete 20/20 ; vendor-depot 80/80 ; dashboard-back-navigation 66/66 ; client-dashboard OK ; auth-routing 17 scénarios OK
- [x] pnpm build exécuté avec succès
- [ ] Manual verification done — session vendeur réelle non disponible ici ; à confirmer en staging/production avec un accès promotionnel actif (navigation, URL directes, actualisation, expiration)
- [x] Documentation updated (ce rapport)
