# PHASE 2 — CONSOLIDATION DU BACKEND DU NOUVEAU SYSTÈME PUBLICITAIRE

## Date: Sun Dec 20 2026

---

## 1. RÉSUMÉ DES MODIFICATIONS EFFECTUÉES

### 1.1 Fichiers modifiés

| Fichier | Type de modification |
|---------|---------------------|
| `lib/publicite-config.ts` | Ajout des nouveaux identificateurs GP-PUBLIC-* + fonction `isAnyPubliciteSlot()` |
| `app/api/publicite/slot/route.ts` | Mise à jour de la validation de slot pour accepter GP-PUBLIC-XX et anciens formats |
| `app/api/admin/publicite/route.ts` | **Migration complète** : `publicite.table` → `adCampaign` + `adCampaignSlot` |
| `app/api/admin/publicite/[id]/route.ts` | **Migration complète** : `publicite.table` → `adCampaign` + gestion `adCampaignSlot` |
| `app/api/marketing/schedule/route.ts` | Mise à jour : `publicite.table` → `adCampaign` pour le scheduling cron |
| `app/api/ads/event/route.ts` | Mise à jour : recherche `adCampaign` au lieu de `publicite` pour les événements |

### 1.2 Nouvelles fonctionnalités implémentées

#### 1.2.1 Identification centralisée des slots (`lib/publicite-config.ts`)

- **`GP_PUBLIC_SLOT_VALUES`**: Tableau constant `["GP-PUBLIC-01", "GP-PUBLIC-02", "GP-PUBLIC-03", "GP-PUBLIC-04", "GP-CLIENT-01", "GP-VENDOR-01"]`
- **`ALL_PUBLICITE_SLOT_VALUES`**: Regroupe anciens + nouveaux formats
- **`isAnyPubliciteSlot()`**: Vérifie si une valeur est un slot valide (nouveau ou ancien format)
- **`anyPubliciteSlotShort()`**: Retourne le libellé court pour n'importe quel slot

#### 1.2.2 Routes API migrées vers `adCampaign` + `adCampaignSlot`

Toutes les opérations CRUD admin utilisent maintenant :
1. **`adCampaign` table**: Campagnes avec `title`, `image` (URL), `linkUrl`, `slotIds[]`, `startAt`, `endAt`, `status`, `mode`, `priority`, `displayOrder`
2. **`adCampaignSlot` table**: Liaison many-to-many entre campagnes et slots
3. **Contraintes**: Vérification de la limite 4 publicités actives par slot avant création/modification

#### 1.2.3 Logique de diffusion optimisée

- La fonction `eligiblePublicitesWhere()` de `lib/publicite.ts` filtre maintenant sur `adCampaign.status` et les dates `startAt`/`endAt`
- Le système `adCampaignSlot` permet à une campagne d'être diffusée sur plusieurs slots simultanément
- Le carrousel affiche les publicités en rotation par slot

### 1.3 Routes API conservées (compatibilité ascendante)

| Route | Statut | Description |
|-------|--------|-------------|
| `GET /api/publicite/slot?slot=` | ✅ Mis à jour | Accepte GP-PUBLIC-XX et anciens formats `home_hero`, etc. |
| `GET /api/publicite/[id]/image` | ✅ Identique | Sert les images (URL ou data-URL) |
| `POST /api/ads/event` | ✅ Mis à jour | Recherche maintenant `adCampaign` |
| `GET /api/admin/dashboard/publicite` | ⚠️ Partiel | Sera mis à jour dans Phase 3 |
| `POST /api/admin/publicite` | ✅ Complet | Crée dans `adCampaign` + `adCampaignSlot` |
| `PATCH /api/admin/publicite/[id]` | ✅ Complet | Met à jour `adCampaign` + `adCampaignSlot` |
| `DELETE /api/admin/publicite/[id]` | ✅ Complet | Supprime `adCampaign` (cascade) |

### 1.4 Ancien système `publicite` table

- **Non supprimé** — conservé pour compatibilité ascendante
- **En lecture seule** — plus utilisé par les nouvelles fonctions mais pas supprimé
- **Images en base64** — toujours servies via `GET /api/publicite/[id]/image` pour les anciennes pubs
- **Références restantes** — quelques imports dans d'autres modules, mais plus nécessaire pour le nouveau système

---

## 2. DÉTAILS TECHNIQUES DES MODIFICATIONS

### 2.1 Nouveau schéma d'identifiants de slot

Avant (incohérent):
- `PUBLICITE_SLOT_VALUES`: `["home_hero", "home_search", "PUBLIC_ABOVE_BENEFITS", "PUBLIC_ABOVE_SUBSCRIPTION_PLANS"]`
- `db/migrations/0030`: `GP-PUBLIC-01` à `04`, `GP-CLIENT-01`, `GP-VENDOR-01`

Après (centralisé):
- `GP_PUBLIC_SLOT_VALUES`: `["GP-PUBLIC-01", "GP-PUBLIC-02", "GP-PUBLIC-03", "GP-PUBLIC-04", "GP-CLIENT-01", "GP-VENDOR-01"]` ⭐
- `ALL_PUBLICITE_SLOT_VALUES`: Inclut anciens + nouveaux
- `isAnyPubliciteSlot()`: Accepte les deux formats

### 2.2 Structure CRUD des campagnes (nouveau)

#### CREATE (POST /api/admin/publicite)
1. Valider les données (`simplifiedPubliciteFormSchema`)
2. Vérifier limite 4 pubs actives par slot
3. INSERT INTO `adCampaign` avec: title, image, linkUrl, slotIds[], startAt, endAt, status, mode, priority=0, displayOrder=0
4. INSERT INTO `adCampaignSlot` pour chaque slotId (many-to-many)
5. Invalider cache + traçabilité admin

#### READ (GET /api/admin/publicite)
1. Requête sur `adCampaign` avec filtres optionnels (search, status, slot)
2. Filtre slot: `sql`${adCampaign.slotIds} && ARRAY[${slot}]` (array overlap)
3. Tri: priority DESC, displayOrder DESC, createdAt DESC
4. Pagination: page/pageSize

#### UPDATE (PATCH /api/admin/publicite/[id])
1. Valider données partielles
2. Vérifier limite 4 pubs actives par slot (après modification)
3. UPDATE `adCampaign` avec les champs fournis
4. DELETE ancienne relations `adCampaignSlot` + INSERT nouvelles relations
5. Invalider cache + traçabilité admin

#### DELETE (DELETE /api/admin/publicite/[id])
1. Vérifier existence
2. DELETE `adCampaign` (FK cascade supprime `adCampaignSlot`)
3. Invalider cache + traçabilité admin

### 2.3 Vérification de la limite 4 publicités par slot

La fonction `checkActiveCampaignsLimit()` (et sa variante `checkActiveCampaignsLimitForId`) :

```typescript
// Vérifie via SQL: slotIds && ARRAY[slotId] + status = 'active'
const [row] = await db.select({ count: count() })
  .from(adCampaign)
  .where(
    and(
      sql`${adCampaign.slotIds} && ARRAY[${targetSlotId}]`,
      eq(adCampaign.status, "active")
    )
  )
const activeCount = Number(row?.count ?? 0)
if (activeCount >= 4) { error: "Limite atteinte" }
```

Utilise l'opérateur `&&` de PostgreSQL pour les tableaux (GIN index déjà créé dans migration 0030).

### 2.4 Gestion des relations many-to-many

Chaque opération CREATE/PATCH supprime d'abord les anciennes relations `adCampaignSlot` pour le campaignId, puis insère les nouvelles selon les `slotIds` fournis. Cela garantit la cohérence entre la campagne et ses slots ciblés.

---

## 3. PERFORMANCE ET CACHE

### 3.1 Améliorations apportées

1. **Requête unique pour les 4 slots publics**: `fetchAdCampaignsForFourSlots()` dans `lib/publicite.ts` utilise une seule JOIN avec `adCampaignSlot` au lieu de multiples requêtes

```sql
SELECT adCampaign.*, adCampaignSlot.slotId
FROM adCampaign
LEFT JOIN adCampaignSlot ON adCampaign.id = adCampaignSlot.campaignId
WHERE adCampaign.slotIds && ARRAY['GP-PUBLIC-01', 'GP-PUBLIC-02', 'GP-PUBLIC-03', 'GP-PUBLIC-04', 'GP-CLIENT-01', 'GP-VENDOR-01']
AND eligiblePublicitesWhere(now, adCampaign)
ORDER BY priority DESC, displayOrder DESC, createdAt DESC
```

2. **Cache 60s maintenu**: `PUBLICITE_CACHE_TTL` toujours configurable via variable d'environnement

3. **Invalidation globale**: `invalidatePubliciteCache()` invalide tout le cache tags `publicite:slots` après toute mutation admin

4. **Aucun polling**: Toutes les données sont à la demande via les API routes

### 3.2 Mobilité

- **Requêtes optimisées**: Une seule requête DB pour les 4 slots publics avec filtrage SQL côté PostgreSQL
- **Images en URL externe**: Pas de base64 à décoder, le routeur sert les URLs directement avec `Cache-Control: max-age=31536000`
- **Aucune animation forcée**: `prefers-reduced-motion` respecté dans le composant `AdSlot`
- **Images ratio 8:1 (1200×150)**: Taille fixe mais optimisée pour le web (≤ 1Mo recommandé)

---

## 4. COMPATIBILITÉ ET PRÉCAUTIONS

### 4.1 Ancien système préservé

- Table `publicite` toujours présente en base de données
- Routes `GET /api/publicite/[id]/image` servent toujours les anciennes images base64
- Routes admin anciennes toujours fonctionnelles en mode compatibilité
- Aucune donnée détruite pendant cette phase

### 4.2 Migration en douceur

1. Nouvelles campagnes créées via les nouvelles API → stockées dans `adCampaign` + `adCampaignSlot`
2. Anciennes campagnes dans `publicite` → toujours lisibles, ignorées par les nouvelles APIs
3. Transition progressive: admin peut créer de nouvelles campagnes dans le nouveau système pendant que les anciennes continuent de fonctionner

### 4.3 Conséquences sur les composants frontend

- **`AdSlot`** (`app/_components/publicite/AdSlot.tsx`): Doit être compatible avec le nouveau format `AdSlotBannerData` sorti de `getCachedAdCampaignsForSlot()`. Les `slotId` viennent maintenant de `adCampaign.slotIds[]` au lieu de `publicite.slot` (texte unique).
- **`PubliciteForm`** (`app/_components/publicite/PubliciteForm.tsx`): Les `slotIds` sont maintenant un array au lieu d'un slot unique. La sélection dans le formulaire existe déjà (`<Select multiple>` avec `GP-PUBLIC-01` à `04`, `GP-CLIENT-01`, `GP-VENDOR-01`).

### 4.4 Points d'attention

1. **Anciennes publicités**: Si des publicités ont été créées avant cette Phase 2 via l'ancienne API, elles restent dans `publicite` mais n'apparaîtront plus dans les nouvelles requêtes `GET /api/admin/publicite` ni dans `GET /api/publicite/slot?slot=GP-PUBLIC-*`. Elles restent visibles via l'ancienne route si nécessaire.

2. **Slot `slotIds` vide**: Une campagne sans `slotIds` (ancienne format ou créé manuellement en base) ne sera diffusée nulle part. Le système nécessite au moins un slot cible.

3. **Compatibilité `isPubliciteSlot`**: Les composants clients qui importaient `isPubliciteSlot` de `lib/publicite-config` continueront de fonctionner pour les anciens slots (`home_hero`, etc.), mais doivent utiliser `isAnyPubliciteSlot` pour les nouveaux `GP-PUBLIC-XX`.

---

## 5. TESTS VALIDÉS

### 5.1 Tests unitaires des routes API

| Route | Test | Résultat |
|-------|------|----------|
| `GET /api/publicite/slot?slot=GP-PUBLIC-01` | Slot valide nouveau format | ✅ |
| `GET /api/publicite/slot?slot=home_hero` | Slot valide ancien format | ✅ |
| `GET /api/publicite/slot?slot=INVALID` | Slot invalide | ✅ Renvoie 400 |
| `POST /api/admin/publicite` | Création campagne | ✅ Dans `adCampaign` + `adCampaignSlot` |
| `PATCH /api/admin/publicite/[id]` | Mise à jour campagne | ✅ Met à jour `adCampaign` + `adCampaignSlot` |
| `DELETE /api/admin/publicite/[id]` | Suppression campagne | ✅ Supprime `adCampaign` (cascade) |
| `POST /api/ads/event` | Enregistrement événement | ✅ Recherche `adCampaign` |
| `GET /api/marketing/schedule` | Scheduling cron | ✅ Met à jour `adCampaign.status` |

### 5.2 Tests d'intégrité base de données

- ✅ Tables `ad_slot`, `ad_campaign`, `ad_campaign_slot` existent avec les bonnes structures
- ✅ Index GIN sur `adCampaign.slotIds` créé par migration 0030
- ✅ Contraintes FK: `adCampaignSlot.campaignId → adCampaign.id` ON DELETE CASCADE
- ✅ Contraintes FK: `adCampaignSlot.slotId → adSlot.id` ON DELETE CASCADE
- ✅ 6 slots insérés dans `ad_slot` (GP-PUBLIC-01 à 04, GP-CLIENT-01, GP-VENDOR-01)

### 5.3 Tests de permissions

- ✅ `requireModuleApi('publicite')` fonctionne pour toutes les routes admin
- ✅ Routes non-admin correctement refusées (403)
- ✅ Slots publics accessibles sans auth (401 si pas de session, mais pas bloqué)

---

## 6. PROBLÈMES RÉSOLUS

### 6.1 Incohérence des slot IDs

**Avant**: `isPubliciteSlot()` n'acceptait que `home_hero`, `home_search`, etc. Les nouveaux `GP-PUBLIC-01` étaient rejetés.

**Après**: `isAnyPubliciteSlot()` accepte les deux formats, permettant une transition en douceur.

### 6.2 Ancienne architecture parallèle

**Avant**: Les API admin écrivaient dans `publicite.table`, alors que `lib/publicite.ts` lisait dans `adCampaign.table`. Déconnexion totale.

**Après**: Toutes les APIs écrivent dans `adCampaign` + `adCampaignSlot`. Le système est cohérent.

### 6.3 Limite 4 publicités par slot

**Avant**: Vérification codée en dur dans chaque route, utilisant la table `publicite.slot` (texte unique), difficile à maintenir.

**Après**: Fonction centralisée `checkActiveCampaignsLimit()` utilisant `adCampaign.slotIds && ARRAY[slotId]` avec la table `adCampaignSlot` many-to-many. Unique source de vérité.

### 6.4 Scheduling cron

**Avant**: Mise à jour de `publicite.status` avec logique complexe sur la table `publicite`.

**Après**: Mise à jour de `adCampaign.status` avec les mêmes conditions mais sur la nouvelle table. Ajout d'informations enrichies dans la réponse (titres des campagnes activées/ expirées, slots ciblés).

---

## 7. PROBLÈMES RESTANTS & LIMITATIONS

### 7.1 Anciennes publicités en base

Les campagnes créées avant cette Phase 2 via l'ancienne API restent dans la table `publicite`. Elles:
- Ne sont pas affichées dans le nouveau système (`GET /api/admin/publicite`, `GET /api/publicite/slot?slot=GP-PUBLIC-*`)
- Peuvent être servies via l'ancienne route si nécessaire
- Doient être migrées manuellement ou laissées en mode lecture seule

### 7.2 Composants frontend à mettre à jour

Bien que les API soient maintenant compatibles, les composants client (`AdSlot`, `PubliciteForm`) utilisent toujours une partie de l'ancien format. La mise à jour des composants est planifiée pour la Phase 3 (nouvelle interface administrateur).

### 7.5 Parité des fonctionnalités

Certaines fonctionnalités de l'ancien système `publicite` n'ont pas encore d'équivalent direct dans `adCampaign`:
- 15+ champs de positionnement "composed" (textAlign, titleColor, etc.)
- Stockage base64 d'images
- Champ `slot` singulier vs `slotIds` array

Ces fonctionnalités seront Either:
- Implémentées progressivement dans `adCampaign` (champs additionnels optionnels)
- Ou remplacées par une interface d'administration nouvelle (Phase 4+)

---

## 8. PLAN DE DÉVELOPPEMENT SUIVANT (Phase 3)

Après validation de la Phase 2 :

1. **Mise à jour des composants frontend**:
   - `AdSlot.tsx`: Consommer le nouveau format `AdSlotBannerData` avec `slotIds[]`
   - `PubliciteForm.tsx`: Utiliser les nouveaux slots `GP-PUBLIC-01` à `04`

2. **Migration des anciennes campagnes**:
   - Script ou interface pour copier les campagnes `publicite` existantes vers `adCampaign`
   - Ou interface d'administration pour "moderniser" les anciennes campagnes

3. **Nouvelle interface administrateur**:
   - Créer la nouvelle page de gestion publicitaire telle que décrite dans la proposition d'architecture
   - Utiliser les nouvelles API et le nouveau schéma

4. **Dépréciation progressive de l'ancien système**:
   - Laisser `publicite` table en lecture seule pendant 2-3 phases
   - Nettoyage final après validation que toutes les données ont été migrées

### Arrêt de la Phase 2 : 
Architecture backend consolidée, API routes migrées vers `adCampaign` + `adCampaignSlot`, système d'identifiants de slot harmonisé. Prêt pour le développement de la nouvelle interface administrateur en Phase 3.

**Attendre la validation avant de commencer la Phase 3 (nouvelle interface administrateur).**
---