# Review: Déverrouillage Recherche vendeur

## Summary

Approve. Modification minimale et ciblée : l'entrée « Rechercher du gaz » dans la sidebar du dashboard vendeur est rendue systématiquement accessible, indépendamment du statut d'abonnement. Toutes les autres restrictions d'abonnement sont préservées.

## Findings

### Critical

—Aucun.

### High

—Aucun.

### Medium

—Aucun.

### Low

—Le build `pnpm build` n'a pas pu être exécuté dans cet environnement (CMD.EXE ne supporte pas les chemins UNC `\\wsl.localhost\...` ; Node.js WSL est v18, trop vieux pour Next.js 16 qui requiert >=20.9.0). Il s'agit d'une contrainte environnementale préexistante, non liée à la modification.

## Checklist

- [x] TypeScript clean — `tsc --noEmit` via WSL : aucune erreur dans `dashboard-nav.ts` (erreurs préexistantes uniquement dans d'autres fichiers)
- [x] ESLint clean — aucune erreur dans `dashboard-nav.ts` (un warning préexistant sur l'import inutilisé `Archive`, sans rapport)
- [x] Tests pass — 40 tests `vendor-promo-full-access-tests` passés ; 17 scénarios `auth-routing-tests` passés ; 7 tests `search-results-url-tests` passés
- [ ] Build — non exécutable dans cet environnement (contrainte préexistante)
- [x] Documentation updated — ce rapport archivé
