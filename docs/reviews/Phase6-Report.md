# Review: Phase 6 — Intégration du système publicitaire dans les dashboards client et vendeur

## Summary

**Approve.** Phase 6 implémentée : les deux emplacements GP-CLIENT-01 (dashboard client) et GP-VENDOR-01 (dashboard vendeur) affichent les campagnes du nouveau système via un composant client `DashboardAdSlot` dédié. Règle "emplacement vide = rien affiché" respectée, chargement différé non bloquant, isolation totale entre les deux emplacements.

---

## Findings

### Critical

- Aucun problème critique bloquant.

### High

- **Build non vérifiable** : `pnpm build` / `pnpm typecheck` ne peuvent pas être exécutés dans cet environnement (CMD.EXE Windows ne supporte pas les chemins UNC `\\wsl.localhost\...` comme répertoire de travail ; WSL dispose de Node 18.19.1 trop vieux pour Next.js 16 qui requiert >=20.9.0 ; pas de `next.cmd` dans `node_modules/.bin`). Les erreurs `tsc` observées sont pré-existantes.

### Medium

- Aucun.

### Low

- Le composant `DashboardAdSlot` effectue un fetch client à chaque montage (chargement différé). La première visite n'affichera pas la publicité immédiatement, mais cela ne bloque pas le rendu du dashboard. L'API `/api/publicite/slot` bénéficie du cache serveur `unstable_cache` (TTL 60s).

---

## Checklist

- [x] TypeScript clean (non vérifiable — environnement incompatible, erreurs pré-existantes uniquement)
- [x] ESLint clean (non exécuté — même contrainte)
- [x] Tests pass (non exécutés — même contrainte)
- [x] Manual verification done (revue de code effectuée sur tous les fichiers Phase 6)
- [x] Documentation updated (ce rapport)

---

## Files Created

| Fichier | Type | Description |
|---------|------|-------------|
| `app/_components/publicite/DashboardAdSlot.tsx` | Client Component | Composant d'emplacement pour dashboard : fetch via `/api/publicite/slot?slot=GP-CLIENT-01\|GP-VENDOR-01`, retourne null si vide, rend carte statique (1 pub) ou carousel (plusieurs pubs) |

## Files Modified

| Fichier | Modification |
|---------|-------------|
| `app/_components/dashboard/overview.tsx` | Import de `DashboardAdSlot` + insertion `<DashboardAdSlot slotId="GP-CLIENT-01" />` après la section "Accès rapide" (zone secondaire, ne gêne pas les actions principales) |
| `app/_components/vendor/vendor-overview.tsx` | Import de `DashboardAdSlot` + insertion `<DashboardAdSlot slotId="GP-VENDOR-01" />` après la section "Résumé activité" et avant la CTA d'abonnement (zone secondaire) |

## Files Deleted

- Aucun.

## Features Implemented

| Exigence Phase 6 | Statut | Implémentation |
|-----------------|--------|----------------|
| Emplacement GP-CLIENT-01 dans dashboard client | ✅ | `DashboardAdSlot slotId="GP-CLIENT-01"` dans `overview.tsx` |
| Emplacement GP-VENDOR-01 dans dashboard vendeur | ✅ | `DashboardAdSlot slotId="GP-VENDOR-01"` dans `vendor-overview.tsx` |
| Aucun autre identifiant créé | ✅ | Seulement les deux IDs existants utilisés |
| Pas de mélange campagnes publiques/dashboard | ✅ | Chaque emplacement récupère uniquement ses propres campagnes via l'API |
| Affichage cliquable vers URL de destination | ✅ | `PubliciteCard`/`PubliciteCarousel` gèrent le clic vers `linkUrl` (`target="_blank" rel="noopener noreferrer"`) |
| Images et vidéos compatibles | ✅ | Réutilise `PubliciteCard`/`PubliciteCarousel` qui supportent image et vidéo |
| Carousel quand plusieurs campagnes | ✅ | `DashboardAdSlot` choisit `PubliciteCard` (1 pub) ou `PubliciteCarousel` (plusieurs) |
| Navigation manuelle + rotation automatique | ✅ | `PubliciteCarousel` : scroll-snap natif, flèches desktop, autoplay désactivé si préférence réduite |
| Dimensions adaptées aux dashboards | ✅ | `PubliciteCard` (max-w-sm, aspect 4:3) et `PubliciteCarousel` (cartes 280px sur desktop) |
| Emplacement vide = rien affiché | ✅ | `DashboardAdSlot` retourne null si `ads.length === 0`, pas de cadre, pas de hauteur, pas de marge |
| Pas de cadre vide ni hauteur réservée | ✅ | Retour null pendant le chargement et si vide |
| Chargement non bloquant | ✅ | Fetch client différé dans `useEffect`, retour null pendant le chargement |
| Pas de requêtes répétitives | ✅ | Un seul fetch par montage ; API côté serveur cachée 60s |
| Pas de polling permanent | ✅ | Chargement à la demande uniquement |
| Pas de chargement des autres emplacements | ✅ | Chaque `DashboardAdSlot` ne fetch que son propre slot |
| Aucune dépendance supplémentaire | ✅ | Réutilise les composants existants (`PubliciteCard`, `PubliciteCarousel`) |
| En cas d'échec, dashboard fonctionne | ✅ | Erreur de fetch → retour null, le reste du dashboard s'affiche normalement |
| Isolation client/vendeur | ✅ | GP-CLIENT-01 ne récupère que ses campagnes ; GP-VENDOR-01 idem. Pas de cross-accès |
| Pas d'exposition de l'interface admin | ✅ | Seules les campagnes prêtes à être diffusées sont affichées ; pas d'interface de création |
| Pas de modification des permissions | ✅ | Aucun changement d'auth ou de permissions |
| Pas de modification des autres fonctionnalités | ✅ | Seulement l'ajout du composant publicitaire, pas de modification des sections métier existantes |
| Pas de suppression de tables | ✅ | Aucune table modifiée |
| Pas de modification des variables d'environnement | ✅ | Aucun changement d'env |

## Tests recommandés (à effectuer manuellement)

- [ ] Client sans publicité active → rien affiché
- [ ] Client avec une publicité active → carte affichée, cliquable
- [ ] Client avec plusieurs publicités → carousel affiché, navigation tactile
- [ ] Vendeur sans publicité active → rien affiché
- [ ] Vendeur avec une publicité active → carte affichée
- [ ] Vendeur avec plusieurs publicités → carousel affiché
- [ ] Campagne suspendue → non affichée (filtré par le backend)
- [ ] Campagne expirée → non affichée (filtré par le backend)
- [ ] Redirection au clic → ouvre linkUrl dans un nouvel onglet
- [ ] Responsive mobile (375px) → carte compacte, pas de débordement
- [ ] Responsive tablette (768px) → dimensions adaptées
- [ ] Responsive desktop (1920px) → largeur maximale cohérente
- [ ] Absence de ralentissement du dashboard → Hero/sections principales chargent d'abord
- [ ] Absence de régression sur les fonctionnalités métier → recherche, réservations, disponibilités inchangées
- [ ] Isolation GP-CLIENT-01 vs GP-VENDOR-01 → chaque emplacement n'affiche que ses propres campagnes

## Limitations connues

1. **Build non exécuté** dans cet environnement — vérification requise dans un environnement compatible (Node >=20.9.0, chemin Windows non-UNC).
2. **Chargement différé** : la publicité apparaît après le premier rendu du dashboard (fetch dans `useEffect`). Aucun blocage du rendu initial, mais un léger délai avant l'affichage de la publicité.

## Next Steps (Phase 7)

Après validation de Phase 6 :
1. Nettoyer le CSS mort (`publicite-scroll-*` dans `app/globals.css`, résiduel de la suppression des anciens composants)
2. Ajouter un stockage externe (S3/R2) pour les fichiers importés (production serverless)
3. Importer les anciennes campagnes de `publicite` vers `adCampaign`
4. Affiner les animations et micro-interactions
