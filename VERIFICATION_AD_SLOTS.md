# Vérification des emplacements publicitaires GazPoints

## Slots confirmés (4 exactement)

| Ordre | Slot | Position | Fichier |
|-------|------|----------|---------|
| 1 | `home_hero` | Après `<Hero />` | `app/(public)/page.tsx` lign.86-90 |
| 2 | `home_search` | Dans `<Hero />`, au-dessus de "Trouver mon Gaz" | `app/hero.tsx` lign.61-66 |
| 3 | `PUBLIC_ABOVE_BENEFITS` | Juste avant `<Benefices />` | `app/(public)/page.tsx` lign.92-96 |
| 4 | `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` | Juste avant `<Acces />` | `app/(public)/page.tsx` lign.102-106 |

## Anciens slots retirés

| Slot | Statut | Raison |
|------|--------|--------|
| `PUBLIC_ABOVE_CURRENT_SITUATION` | ❌ Retiré | Supprimé de `publicite-config.ts` |
| `PUBLIC_ABOVE_RELIABILITY` | ❌ Retiré | Supprimé de `publicite-config.ts` |

## Composants de rendu

| Slot | Composant |
|------|-----------|
| `home_hero` | `PubliciteWithBadge` + `PubliciteCarousel` |
| `home_search` | `PubliciteCarousel` (dans Hero) |
| `PUBLIC_ABOVE_BENEFITS` | `PubliciteWithBadge` + `PubliciteCarousel` |
| `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` | `PubliciteWithBadge` + `PubliciteCarousel` |

## Conclusion

**4 slots actifs**, tous rendus sur la page d'accueil publique. Aucun doublon. Aucun fichier modifié durant l'audit (état read-only).