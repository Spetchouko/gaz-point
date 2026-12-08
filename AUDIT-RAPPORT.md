# AUDIT APPROFONDI — Formulaire modification point de vente GazPoints

## État actuel analysé

### 1. Structure du formulaire (vendor-depot-manager.tsx)
- **4 étapes actuelles** (lignes 44-49) :
  1. Informations du dépôt
  2. Marques et formats
  3. Services proposés
  4. Vérification

- **État du formulaire** (vendor-depot-form-state.ts) contient :
  - `name`, `district`, `address`, `phone` — informations générales
  - `brands`, `formats` — listes de sélection
  - `deliveryEnabled`, `deliveryFee` — livraison
  - `exchangeEnabled`, `exchangeFee`, `exchangeBrands`, `exchangeFormats` — échange
  - `gasSaleEnabled`, `gasSaleFee`, `gasSaleBrands`, `gasSaleFormats` — vente bouteilles complètes
  - `consigneEnabled`, `consigneFee`, `consigneBrands`, `consigneFormats`, `consigneTarifs` — **consigne** (à supprimer)
  - `gasSaleTarifs` — mêmes propositions que exchange mais pour vente

### 2. Composants impliqués
- `app/_components/vendor/vendor-depot-manager.tsx` — gestionnaire multi-étapes
- `lib/vendor-depot-form-state.ts` — type de l'état du formulaire
- `app/_components/vendor/vendor-services-manager.tsx` — interface d'édition des tarifs par service
- `app/disponibilite/[id]/components/disponibilite-detail.tsx` — page de détails

### 3. Services actuellement supportés
D'après le code, 3 services sont configurables :
1. **Livraison** (`deliveryEnabled` + `deliveryFee`)
2. **Échange de bouteilles** (`exchangeEnabled` + `exchangeBrands` + `exchangeFormats` + `exchangeTarifs` via vendor-services-manager)
3. **Vente de bouteilles complètes** (`gasSaleEnabled` + `gasSaleBrands` + `gasSaleFormats` + `gasSaleTarifs` via vendor-services-manager)
4. **Consigne** (`consigneEnabled` + `consigneBrands` + `consigneFormats` + `consigneTarifs`) — **CIBLE POUR SUPPRESSION**

### 4. Composants de saisie des tarifs
- `app/_components/vendor/vendor-services-manager.tsx` gère l'interface d'édition pour chaque service
- Composants `TarifListInput`, `Input type="text" inputMode="numeric"`, Select Radix
- Chaque service a ses propres états de marques/grammages/prix

### 5. Points d'anomalie repérés

#### A. Structure en 4 étapes → 3 étapes demandées
L'étape 3 "Services proposés" doit être fusionnée ou remplacée. L'étape 3 doit présenter uniquement :
- Échange de bouteilles (consigne)
- Vente de bouteilles complètes
Supprimer "Consigner la bouteille" comme service indépendant.

#### B. Service "Consigner la bouteille" à supprimer
- Le champ `consigneEnabled`/`consigneTarifs` doit être supprimé
- Plus aucune interface ne doit permettre de configurer la consigne comme service à part entière
- Les données existantes de consigne doivent être soit migrées vers l'un des deux services restants, soit neutralisées

#### C. Erreurs de texte sur page de détails (non encore abordées)
D'après l'audit requis :
- Bouton "Retour" affiche des caractères anormaux (fragments de code type "U00E0")
- Carte "Informations du point de vente" : "Don-tirer les enregistrer pour cette établissement" → "Données enregistrées pour cet établissement"
- Carte "Disponibilité" : "Référence rattachée à ce point de texte" à vérifier
- Carte "Services proposés" : titres, descriptions, libellés de services à revoir

#### D. Cartes "Services proposés" sur page de détails
- Doit conserver uniquement 3 catégories : Livraison, Échange de bouteilles, Vente de bouteilles complètes
- Supprimer la carte "Consigne" indépendante
- restructurer les affichages des tarifs (marque | grammage | prix)

### 6. Péril de données existantes
- Les points de vente existants ont peut-être des données `consigneEnabled`, `consigneTarifs` en base
- Doivent être migrés ou neutralisés sans perte informationnelle
- Les anciens formulaires ne doivent pas casser

### 7. Fichiers prioritaires à modifier

| Priorité | Fichier | Modifications |
|----------|---------|---------------|
| **P0** | `lib/vendor-depot-form-state.ts` | Enlever `consigneEnabled`, `consigneFee`, `consigneBrands`, `consigneFormats`, `consigneTarifs` ; ajuster `EMPTY_DEPOT_FORM` |
| **P0** | `app/_components/vendor/vendor-depot-manager.tsx` | Passer de 4 à 3 étapes ; restructurer la navigation ; enlever références consigne |
| **P0** | `app/_components/vendor/vendor-services-manager.tsx` | Enlever le mode "consigne" ; ne garder que exchange + gasSale |
| **P1** | `app/disponibilite/[id]/components/disponibilite-detail.tsx` | Restructurer cartes services : 3 seulement ; supprimer carte consigne |
| **P1** | Pages divers (avis/public, etc.) | Corriger textes d'erreur encodage |
| **P2** | Divers composants d'affichage | Ajuster affichage selon nouveaux états |

### 8. Plan de transition

**Phase 1 — Audit & Documentation** (courante) :
- Documenter toutes les anomalies
- Valider que les tests existants passent
- S'assurer que la base de données a la structure actuelle

**Phase 2 — Modifications code** :
- Enlever consigne du state type
- Restructurer le formulaire en 3 étapes
- Adapter l'UI vendor-services-manager
- Corriger les textes sur pages détails

**Phase 3 — Tests** :
- `pnpm test:vendor-depot` doit toujours passer
- `pnpm test:vendor-tarif` doit toujours passer
- `pnpm typecheck` sans erreur
- `next build` réussit
- Scénarios manuels : créer/modifier point de vente, configurer échange+vente, pas de consigne

**Phase 4 — Déploiement** :
- `next build` en production
- Surveillance des données existantes

## CONCLUSION DE L'AUDIT

L'existant fonctionne mais nécessite une restructuration majeure pour :
1. Passer de 4 à 3 étapes dans le formulaire de modification
2. Supprimer complètement le service "Consigner la bouteille" en tant que service indépendant
3. Corriger plusieurs erreurs d'encodage et de traduction sur les pages de détails
4. Restructurer l'affichage des services sur la page de détails pour n'afficher que 3 cartes

Le code actuel supporte 4 services (livraison, échange, vente, consigne) mais la demande vise à n'en garder que 3 (livraison, échange, vente) avec une navigation progressive harmonisée.

**Prochaine étape :** débuter les modifications en commençant par la restructuration du state type, puis du composant multi-étapes.
