# Audit Report - Publicités Frontend GazPoints

**Date**: 2026-12-06  
**Portée**: Page d'accueil publique (app/(public)/)

## 1. COMPTE RENDU DES EMPLACEMENTS PUBLICITAIRES

### Slots définis dans `lib/publicite-config.ts` (4 slots exactly):

| Slot | Label | Position dans la page | Composant de rendu |
|------|-------|----------------------|-------------------|
| `home_hero` | Accueil — sous la bannière d'accueil | Juste après `<Hero />` | `PubliciteWithBadge` + `PubliciteCarousel` |
| `home_search` | Accueil — au-dessus de « Trouver mon Gaz » | Dans `<Hero />` avant le formulaire de recherche | `PubliciteCarousel` |
| `PUBLIC_ABOVE_BENEFITS` | Au-dessus de « Ce que cela vous apporte » | Juste avant `<Benefices />` | `PubliciteWithBadge` + `PubliciteCarousel` |
| `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` | Au-dessus de « Nos profils d'abonnement » | Juste avant `<Acces />` | `PubliciteWithBadge` + `PubliciteCarousel` |

### Statut d'affichage actuel (vérifié dans `app/(public)/page.tsx`) :

| Slot | Effectivement fonctionnel | Fichier/Composant | Commentaires |
|------|--------------------------|-------------------|--------------|
| `home_hero` | ✅ OUI | `page.tsx` lign.86-90 | Après Hero, avec `PubliciteCarousel` |
| `home_search` | ✅ OUI | `hero.tsx` lign.61-66 | Dans Hero, conditionnel sur `searchPublicites.length > 0` |
| `PUBLIC_ABOVE_BENEFITS` | ✅ OUI | `page.tsx` lign.92-96 | Avant Benefices, avec `PubliciteCarousel` |
| `PUBLIC_ABOVE_SUBSCRIPTION_PLANS` | ✅ OUI | `page.tsx` lign.102-106 | Avant Acces, avec `PubliciteCarousel` |

**Bilan précis**: **4 emplacements publicitaires** sont correctement définis et rendus sur la page d'accueil publique. Tous les 4 slots du config sont effectivement fonctionnels.

### Emplacements supplémentaires ou doublons :

Aucun doublon n'a été détecté. La configuration `publicite-config.ts` définit exactement 4 slots et le frontend respecte cette contrainte. Les anciens slots (`PUBLIC_ABOVE_CURRENT_SITUATION`, `PUBLIC_ABOVE_RELIABILITY`) ont été retirés de la config et ne s'affichent plus.

---

## 2. PROBLÈMES IDENTIFIÉS SUR LE COMPOSANT TÉMOIGNAGES

### Fichier concerné : `app/_components/temoignages.tsx`

**Problèmes actuels :**
1. **Cartes trop larges** : `w-[85vw] max-w-sm` peut dépasser la largeur sur desktop
2. **Pas de vrai carrousel** : Utilise `snap-x` avec scroll manuel, pas d'affichage multiple simultané
3. **Boutons Previous/Next** : Fonctionnent par scroll, mais pas de "page active" affichée
4. **Responsive limité** : Une carte par vue, pas d'adaptation intelligente
5. **Accessibilité** : Boutons avec `aria-label` basique, pas de focus management
6. **Tactile** : Aucun gestionnaire d'événements tactile (swipe)
7. **Animation** : Aucune respectation explicite de `prefers-reduced-motion` au niveau du composant

---

## 3. ACTIONS CORRECTIVES NÉCESSAIRES

### OBJECTIF 2 — Refonte cartes "Ils nous font confiance"

- Réduire dimensions cartes
- Reprendre proportions petites cartes de "Ce que cela vous apporte"
- Centrer conteneur avis
- Marges latérales équilibrées
- Alignement sur "Situation courante" (storytelling.tsx)
- Éviter cartes trop larges, espacements excessifs
- Respecter charte graphique GazPoints

### OBJECTIF 3 — Vrai carrousel d'avis

Fonctionnalités requises :
1. Plusieurs cartes simultanément sur ordinateur
2. Adaptation automatique sur tablette/mobile
3. Bouton "Précédent"
4. Bouton "Suivant"
5. Parcourir sans rechargement
6. Transition horizontale fluide
7. Pagination discrète
8. Balayage tactile mobile
9. Navigation clavier
10. Gestion premiers/derniers cartes
11. Intégration automatique nouveaux avis

Constraints : pas de dépendances supplémentaires, réutiliser composants existants.