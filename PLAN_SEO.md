# PLAN DE TRAVAIL - Audit et Optimisation SEO GazPoints

## Routes publiques identifiées

| URL | Type | Statut |
|-----|------|--------|
| / | Accueil | Existe |
| /a-propos | À propos | Existe (à améliorer) |
| /contact | Contact | Existe |
| /services | Services | Existe |
| /devenir-vendeur | Vendeur | Existe |
| /cgu | CGU | Existe |
| /cgv | CGV | Existe |
| /mentions-legales | Mentions légales | Existe |
| /politique-confidentialite | Confidentialité | Existe |
| /politique-cookies | Cookies | Existe |
| /points-de-vente/akwa | Quartier Akwa | Existe |
| /points-de-vente/bonamoussadi | Quartier Bonamoussadi | Existe |
| /points-de-vente/bonanjo | Quartier Bonanjo | Existe |
| /points-de-vente/deido | Quartier Deido | Existe |
| /points-de-vente/bepanda | Quartier Bepanda | Existe |
| /recherche-publique | Recherche publique | Existe |
| /disponibilite/[id] | Détail disponibilité | Existe |

## Stratégie mots-clés par page

| Page | Mot-clé principal | Mots-clés secondaires |
|------|-------------------|----------------------|
| / | bouteille de gaz Cameroun | gaz domestique, disponibilité gaz, point de vente gaz |
| /a-propos | présentation GazPoints | plateforme gaz Cameroun, qui sommes-nous |
| /contact | contacter GazPoints | gazpoints@gmail.com, Douala |
| /services | services GazPoints | abonnement usager, espace vendeur |
| /devenir-vendeur | devenir vendeur gaz | dépôt de gaz, abonnement vendeur |
| /points-de-vente/* | point de vente gaz [quartier] | gaz Douala [quartier], bouteille gaz [quartier] |
| /recherche-publique | recherche disponibilité gaz | vérifier stock gaz, trouver gaz |
| /disponibilite/[id] | réserver bouteille gaz | disponibilité bouteille |

## Problèmes critiques identifiés

1. Sitemap en doublon (staticUrls + generatePublicUrls)
2. Titre /a-propos en double à cause du template + absolute
3. LocalBusinessJsonLd avec adresse siège sur pages de quartier (faux)
4. /recherche-publique absent du sitemap
5. Manifest.json : "MyWebSite" au lieu de GazPoints
6. Email incohérent (gazpoints@gmail.com vs contact@gazpoints.com)

## Fichiers à modifier

- app/sitemap.ts (doublons, ajouter /recherche-publique)
- app/robots.ts (affiner règles)
- app/(public)/a-propos/page.tsx (titre, contenu Phase 4)
- app/layout.tsx (titre template)
- app/(public)/page.tsx (accueil - vérifier LocalBusiness)
- app/(public)/contact/page.tsx (email cohérent)
- app/(public)/services/page.tsx (contenu mince)
- app/(public)/devenir-vendeur/page.tsx (titre majuscule)
- app/(public)/points-de-vente/*/page.tsx (5 fichiers - LocalBusiness faux, contenu similaire)
- app/recherche-publique/page.tsx (titre doublon avec /resultats-recherche)
- app/disponibilite/[id]/page.tsx (canonical dynamique)
- public/manifest.json (nom site)
- llms.txt (améliorer, cohérence régions)
- app/_components/json-ld.tsx (éviter doublons Organization/LocalBusiness)
