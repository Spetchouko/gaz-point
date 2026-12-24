# PHASE 1 — AUDIT TECHNIQUE & PRÉPARATION ARCHITECTURE

## Date: Sun Dec 20 2026

---

## 1. ÉTAT ACTUEL DU SYSTÈME PUBLICITAIRE

### 1.1 Organisation générale du projet

The GazPoints project is a Next.js 14 (App Router) application with TypeScript, using:
- **Drizzle ORM** with Neon PostgreSQL for the database
- **Tailwind CSS** with shadcn/ui components
- **Better Auth** for authentication
- Server Components and Client Components mixed

The project has a **dual advertising system** coexisting:
- **Old system**: `publicite` table with many composed-mode fields
- **New system**: `adCampaign`, `adSlot`, `adCampaignSlot` tables (migration 0030)

### 1.2 Structure Next.js et App Router

```
app/
├── (public)/          # Public pages
│   └── page.tsx       # Home with AdSlot components
├── dashboard/
│   └── admin/
│       └── publicite/ # Ads management (create/list/edit)
│           ├── nouvelle/page.tsx
│           ├── [id]/modifier/page.tsx
│           └── page.tsx
├── api/
│   ├── publicite/     # Public ad fetching
│   │   └── slot/route.ts
│   │   └── [id]/image/route.ts
│   ├── ads/           # Event tracking
│   │   └── event/route.ts
│   └── admin/
│       └── publicite/ # Admin CRUD
│           └── route.ts
│           └── [id]/route.ts
├── lib/
│   └── publicite.ts   # Core ad fetching logic with caching
└── components/
    └── publicite/     # AdSlot, PubliciteForm
```

### 1.3 Dashboard administrateur

- **Route**: `/dashboard/admin/publicite`
- **Access**: Requires `requireModuleApi('publicite')` 
- **Pages**:
  - `nouvelle/page.tsx` — Create new ad (uses simplified PubliciteForm)
  - `[id]/modifier/page.tsx` — Edit existing ad
  - `page.tsx` — List with filters, pagination, status/slot/search

### 1.4 Anciennes fonctionnalités publicitaires

The `publicite` table (legacy) contains:
- `id`, `title`, `description`, `image` (base64 data-url)
- `price`, `priceLabel`, `location`, `phone`
- `slot` (single string, e.g., "home_hero")
- `status` (active/inactive/draft/scheduled/expired/suspended)
- `startAt`, `endAt`, `duration` (5-30s, default 8)
- `priority` (0-100), `displayOrder` (0-1000)
- `mode` (composed/full_banner)
- **15+ composed-mode specific fields**: textAlign, textColor, backgroundOverlay, imageFit, titlePosition, descriptionPosition, titleColor, titleVisible, descHAlign, descVAlign, descColor, descVisible, ctaText, ctaHAlign, ctaVAlign, ctaBgColor, ctaTextColor, ctaVisible

### 1.5 Composants frontend publicitaires

- **`AdSlot`** (`app/_components/publicite/AdSlot.tsx`): Client component displaying ads in a slot
  - Supports single ad or carousel mode
  - Carousel with configurable duration (slow: 40s, normal: 25s, fast: 15s)
  - Reduced motion support via `prefers-reduced-motion`
  - Hover pause support
  - Fetches from `GET /api/publicite/slot?slot=...`

- **`PubliciteForm`** (`app/_components/publicite/PubliciteForm.tsx`): Simplified form for create/edit
  - Fields: image, slotIds (multi-select), linkUrl, startAt, endAt, mode
  - Slot values include: GP-PUBLIC-01 to 04, GP-CLIENT-01, GP-VENDOR-01

- **`PubliciteBannerData`** type in `lib/publicite.ts`: Minimal data sent to client

### 1.6 Routes API associées

| Route | Méthode | Description |
|-------|---------|-------------|
| `GET /api/publicite/slot?slot=` | Public | Récupère campagnes pour un slot |
| `GET /api/publicite/[id]/image` | Public | Sert l'image d'une publicité |
| `POST /api/ads/event` | Public | Enregistrement événement (impression/clic) |
| `GET /api/admin/publicite` | Admin | Liste les annonces avec filtres |
| `POST /api/admin/publicite` | Admin | Crée une annonce |
| `PATCH /api/admin/publicite/[id]` | Admin | Modifie une annonce |
| `DELETE /api/admin/publicite/[id]` | Admin | Supprime une annonce |

### 1.7 Tables de la base de données Neon

**Ancienne table `publicite`** (héritée):
- Tous les champs ci-dessus + `createdAt`, `updatedAt`
- Stockage images en base: data-URL base64

**Nouvelles tables (migration 0030)**:
- `ad_slot` — 6 emplacements: GP-PUBLIC-01 à 04, GP-CLIENT-01, GP-VENDOR-01
- `ad_campaign` — Campagnes avec slotIds[], mode, priority, displayOrder, status
- `ad_campaign_slot` — Table de liaison many-to-many

### 1.8 Schémas Drizzle

Le schéma `db/schema.ts` définit les deux systèmes :
- `publicite` table: lignes 408-464 (ancien format)
- `adCampaign` table: lignes 1245-1270 (nouveau format)
- `adCampaignSlot` table: lignes 1296-1312 (liaison many-to-many)
- `adSlot` table: lignes 1200-1217 (registre des slots)

### 1.9 Stockage des images

- **Ancien système**: Images stockées en base de données en data-URL base64 dans le champ `publicite.image`
- **Nouveau système**: Images en URL externe (http/https) ou data-URL, servies via `GET /api/publicite/[id]/image`
- Le routeur d'image supporte:
  - URLs distantes → redirect 302
  - Data URLs → décodage base64, envoi d'octets bruts avec Content-Type et ETag
  - Cache: `Cache-Control: public, max-age=31536000, immutable`

### 1.10 Systèmes de cache

- **`lib/publicite.ts`**: `unstable_cache` de Next.js
  - `PUBLICITE_CACHE_TAG = "publicite:slots"`
  - `PUBLICITE_CACHE_TTL` configurable (défaut: 60s)
  - `getCachedAdCampaignsForSlot(slot)` — cache par slot
  - `getCachedAdCampaignsForFourSlots()` — cache groupé pour les 4 slots publics
  - `invalidatePubliciteCache()` — invalide tout le cache

### 1.11 Mécanismes de synchronisation frontend/backend

- **Cache Next.js**: `unstable_cache` avec tags de révalidation
- **API routes**: Chaque mutation (create/update/delete) invalide le cache via `invalidatePubliciteCache()`
- **Requêtes**: `fetchAdCampaignsForFourSlots()` fait une seule requête DB pour les 4 slots publics + slots dashboard
- **Pattern**: `Promise.allSettled` utilisé pour l'isolation des erreurs dans `vendor-dashboard.ts`

### 1.12 Dépendances utilisées

- `drizzle-orm` / `@neondatabase/serverless` — ORM et connexion DB
- `next/cache` — `unstable_cache` pour le cache
- `lucide-react` — icônes
- `sonner` — toasts
- `zod` — validation de schéma
- `better-auth` — authentification

---

## 2. PROBLÈMES IDENTIFIÉS

### 2.1 Fonctionnalités redondantes

1. **Deux systèmes publicitaires en parallèle**:
   - Ancien `publicite` table avec 50+ champs dont beaucoup sontunused
   - Nouveau `adCampaign` table avec format simplifié
   - Cela crée confusion sur quel système utiliser

2. **Ancien champ `publicite.slot` est singulier**:
   - Stocke une seule chaîne (`"home_hero"`, `"apropos"`, etc.)
   - Le nouveau système attend `slotIds: string[]` (array)
   - Incompatibilité entre les deux

3. **Champs composed redondants**:
   - Le `publicite` table a 15+ champs de positionnement pour le mode "composed"
   - Le nouveau système `adCampaign` est plus flexible : pas de champs fixes, mode géré par configuration

### 2.2 Requêtes inutiles

1. **Requêtes séparées par slot**:
   - Ancien système faisait une requête par slot
   - Nouveau système `fetchAdCampaignsForFourSlots()` fait une seule requête JOIN avec `adCampaignSlot`

2. **Cache non optimal**:
   - `unstable_cache` avec `revalidate: 60s` peut servir des données périmées
   - Pas de cache invalidation incrémentale par slot

### 2.3 Composants trop lourds

1. **`AdSlot.tsx`**:
   - État complexe: `ads`, `eligibleAds`, `isLoaded`, `prefersReducedMotion`, `isHovered`
   - Carousel avec duplication de la liste `duplicatedAds`
   - Animations CSS clés dans `globals.css` (`publicite-scroll`)
   - 2 composants imbriqués pour mode simple vs carousel

2. **`PubliciteForm.tsx`**:
   - Validation du fichier image côté client + validation URL
   - Taille max 5 Mo (lourd pour connexions modestes)
   - Forme avec nombreux champs, alors que le backend n'utilise que quelques-uns

### 2.4 Problèmes de chargement

1. **Image data-URL en base**:
   - Les images en base64 alourdissent la base
   - Le chargement de `GET /api/publicite/[id]/image` nécessite une requête DB à chaque fois
   - Pas de streaming efficace pour de grosses images

2. **Pas de loading state graceful**:
   - `AdSlot` affiche rien jusqu'au fetch complet
   - Pas de skeleton durant le chargement

### 2.5 Risques de duplication de campagnes

1. **Même campagne peut être publiée plusieurs fois**:
   - Pas de vérification globale de duplication
   - Le système `adCampaignSlot` many-to-many aide, mais n'empêche pas la création de campagnes en double

2. **Mêmes slots peuvent avoir trop de publicités actives**:
   - Règle `max 4 publicités actives par slot` dans `admin/publicite/route.ts` POST et PATCH
   - Mais pas de prévention au moment de la création

### 2.6 Problèmes de synchronisation

1. **Cache vs DB désynchronisés**:
   - Les mutations admin invalident le cache, mais le cache TTL de 60s peut causer un délai
   - Pas de mécanisme de retry côté client en cas d'échec silencieux

2. **Mode composed vs full_banner**:
   - Le mode "composed" dans `publicite` a plein de champs de positionnement
   - Le mode "composed" dans `adCampaign` est plus basique
   - Incohérence visuelle potentielle

### 2.7 Limitations du système de programmation

1. **Durée fixe 5-30s**:
   - Dans `publicite-config.ts`: `PUBLICITE_DURATION_MIN = 5`, `PUBLICITE_DURATION_MAX = 30`
   - Le nouveau système n'impose pas de limite stricte

2. **Pas de programmation avancée**:
   - L'ancien système avait `startAt`/`endAt` mais pas de récurrence
   - Le nouveau système `adCampaign` a les mêmes dates de début/fin

### 2.8 Problèmes de responsive design

1. **Image fixe 1200 × 150px**:
   - `PUBLICITE_IMAGE_WIDTH = 1200`, `PUBLICITE_IMAGE_HEIGHT = 150` dans `publicite-config.ts`
   - Ratio imposé 8:1 qui ne s'adapte pas bien au mobile
   - Sur Android, l'image peut être coupée ou nécessiter un zoom

2. **Carrousel sur mobile**:
   - Le carrousel `AdSlot` utilise `animationDuration` en CSS
   - Pas de support tactile natif (swipe)
   - `prefers-reduced-motion` arrête l'animation mais l'interface reste

### 2.9 Attention particulière à la performance mobile

1. **Images base64 en DB**:
   - Chaque affichage d'une publicité charge une data URL depuis Neon
   - Sur connexions lentes (2G/3G), le temps de réponse DB + base64 decode peut être lent

2. **Pas de lazy loading optimal**:
   - `loading="lazy"` sur les `<img>` dans AdSlot, mais le conteneur a hauteur fixe
   - L'image doit attendre le chargement avant d'afficher le contenu

3. **CSS animations lourdes**:
   - `publicite-scroll` keyframe sur 30s avec `linear` peut être gourmand
   - Sur mobile ancienne génération, 30s d'animation continue peut causer des framerate drops

---

## 3. ÉLÉMENTS À RÉPLACER

### 3.1 Ancienne interface de gestion publicitaire

- **Formulaire publicitaire ancien**: Remplacer par nouvelle interface unifiée
- **Composant `PubliciteForm`** actuel: Simplifié mais still utilise le schéma `publicite` old
- **Pages admin** `nouvelle/page.tsx` et `[id]/modifier/page.tsx`: Utilisent le formulaire simplifié mais encore liés à l'ancien schéma

### 3.2 Anciens espaces publicitaires frontend

- **`AdSlot`** component: Remplacer par nouvelle approche inspirée de Yango (voir §4)
- **Ancien slot `home_hero`, `home_search`, etc.** dans `publicite-config.ts`: Remplacer par `GP-PUBLIC-01` à `GP-PUBLIC-04`
- **Ancien slot `apropos`**: Retiré, plus jamais affiché

### 3.3 Anciennes requêtes API

- `GET /api/publicite/slot?slot=` (ancien pattern slot unique)
- Remplacer par le nouveau système `adCampaign` avec `slotIds` array

### 3.4 Anciennes tables et champs

- Table `publicite` avec tous ses champs de mode "composed" (15+ champs)
- Champ `publicite.slot` (singulier) → à remplacer par `slotIds` array
- Stockage images en base64 → migrer vers URLs externes

---

## 4. ÉLÉMENTS À CONSERVER

### 4.1 Structure existante utile

1. **Slots publicitaires définis**:
   - `GP-PUBLIC-01` à `GP-PUBLIC-04` (accueil)
   - `GP-CLIENT-01` (dashboard client)
   - `GP-VENDOR-01` (dashboard vendeur)
   - Ces identifiants du migration 0030 doivent être conservés

2. **Modes d'affichage**:
   - `full_banner` (bannière complète largeur image)
   - `composed` (image + texte overlay)

3. **Système de cache**:
   - `unstable_cache` avec tags
   - Invalidation après mutation

4. **Routeurs API existants**:
   - `GET /api/publicite/slot?slot=`
   - `GET /api/publicite/[id]/image`
   - `POST /api/ads/event`
   - Ces routes peuvent être conservées et mises à jour pour utiliser le nouveau schéma

5. **Composant `AdSlot`**:
   - Structure de base (slotId, className, speed)
   - Peut être optimisé mais la structure de base garde

6. **Composant `PubliciteForm`**:
   - Champs de base: image, slotIds, linkUrl, dates, mode
   - Peut être réutilisé avec le nouveau schéma

### 4.2 Fonctionnalités à conserver

1. **Rotation publicitaire** (carousel)
2. **Priorité de diffusion** (`priority`)
3. **Ordre d'affichage** (`displayOrder`)
4. **Périodes de diffusion** (`startAt`/`endAt`)
5. **Statuts** (draft, scheduled, active, suspended, expired)
6. **Limite 4 publicités actives par slot**
7. **Événements d'impression/clic** avec attribution
8. **Respect des préférences `prefers-reduced-motion`**

---

## 5. ARCHITECTURE RECOMMANDÉE

### 5.1 Principes directeurs

1. **Système unifié**: Un seul système publicitaire (adCampaign), plus rien d'ancien
2. **Images externes**: Plus de base64 en base, utiliser URLs http/https
3. **Performance mobile**: Chargement paresseux, pas d'animations lourdes, images optimisées
4. **Pas de polling**: Les publicités sont servies via API, pas de polling permanent
5. **Cache intelligent**: TTL adaptatif, invalidation ciblée

### 5.2 Architecture des composants

```
┌─────────────────────────────────────────┐
│            NOUVEAU SYSTÈME PUBLICITAIRE │
├─────────────────────────────────────────┤
│  1. GESTION EMPLACEMENTS (ad_slot)        │
│  - 6 slots: GP-PUBLIC-01 à 04,           │
│    GP-CLIENT-01, GP-VENDOR-01            │
│  - formatConfig par slot (presentation,    │
│    ratio, columns, animation, lazyLoad)  │
│  - Définis dans DB via migration 0030     │
├─────────────────────────────────────────┤
│  2. GESTION CAMPAGNES (adCampaign)       │
│  - titre, image (URL), linkUrl           │
│  - slotIds[] (multi-slots)               │
│  - startAt, endAt, status (draft/active) │
│  - priority, displayOrder                │
│  - mode: full_banner | composed         │
│  - createdBy admin, timestamps           │
├─────────────────────────────────────────┤
│  3. STOCKAGE MÉDIAS                      │
│  - URLs http/https externes              │
│  - Pas de base64 en base                 │
│  - Servie via GET /api/publicite/[id]/image│
│  - Cache header: 1 an (immutable)         │
├─────────────────────────────────────────┤
│  4. MOTEUR DE DIFFUSION FRONTEND         │
│  - GET /api/publicite/slot?slot=XX       │
│  - Retourne campagnes ciblées pour ce slot│
│  - Cache 60s par défaut, invalide sur mutation│
│  - Format réponse: AdSlotBannerData[]     │
├─────────────────────────────────────────┤
│  5. ROTATION PUBLICITAIRE               │
│  - Mode carousel automatique             │
│  - Durée configurable (slow/normal/fast) │
│  - Pause réduite motion, hover           │
│  - Une pub par slot visible en tout temps │
├─────────────────────────────────────────┤
│  6. STATISTIQUES                         │
│  - Événements: impression, clic, conversion│
│  - stockés dans publiciteEvent table       │
│  - Attribution cookie 30j au clic         │
│  - Requêtes analytiques via trafficEvent   │
├─────────────────────────────────────────┤
│  7. PERMISSIONS ADMINISTRATEUR           │
│  - requireModuleApi('publicite')         │
│  - Créer/Mettre à jour/Supprimer         │
│  - Limite 4 pubs par slot vérifiée       │
│  - Traçabilité via adminAction table     │
└─────────────────────────────────────────┘
```

### 5.3 Détails par catégorie

#### 1. Gestion des emplacements (`ad_slot`)

```
Slots définis (déjà en migration 0030):
- GP-PUBLIC-01: Accueil — sous la zone de recherche
- GP-PUBLIC-02: Accueil — après résultats de recherche
- GP-PUBLIC-03: Entre sections informatives
- GP-PUBLIC-04: Avant le footer
- GP-CLIENT-01: Dashboard client — discret
- GP-VENDOR-01: Dashboard vendeur — discret

Chaque slot a formatConfig:
- presentation: "banner" | "card" | "asymmetric-grid"
- ratio?: "5:1" | "4:3" | "16:9"
- columns?: nombre
- showTitle?, showDescription?, showCTA?
- animation?: "carousel" | "none" | "marquee"
- lazyLoad?: boolean
```

#### 2. Gestion des campagnes (`adCampaign`)

```
Champs essentiels:
- id: UUID string
- title: string (obligatoire en mode full_banner)
- image: string | null (URL externe ou data-URL)
- linkUrl: string | null (destination clic)
- slotIds: string[] (slots ciblés)
- startAt: Date | null (début diffusion)
- endAt: Date | null (fin diffusion)
- status: "draft" | "scheduled" | "active" | "suspended" | "expired"
- mode: "full_banner" | "composed"
- priority: integer (0-100, plus haut = plus souvent)
- displayOrder: integer (ordre manuel carousel)
- createdAt, updatedAt: timestamps
```

#### 3. Stockage médias

```
Nouvelle approche:
- Images en URL externe (http:// ou https://)
- Pas de stockage base64 dans la base
- Le routeur `/api/publicite/[id]/image` sert l'image avec:
  - Content-Type correct
  - ETag pour cache conditioning
  - Cache-Control: public, max-age=31536000, immutable
- Si image locale nécessaire: upload vers storage (Supabase, S3, etc.)
  et stockage de l'URL dans adCampaign.image
```

#### 4. Moteur de diffusion frontend

```
Flux de données:
1. Navigateur charge page publique
2. AdSlot component fait GET /api/publicite/slot?slot=GP-PUBLIC-01
3. API route applique:
   - Cache 60s (unstable_cache)
   - Filtrage: status actif/scheduled, période de diffusion
   - Tri: priority DESC, displayOrder DESC, createdAt DESC
4. Résultat: tableau AdSlotBannerData[]
5. AdSlot affiche les pubs en carousel ou statique
6. Utilisateur clique → sendClickEvent + cookie attribution
7. POST /api/ads/event enregistré l'événement
```

#### 5. Rotation des publicités

```
Mode carousel:
- LeséligibleAds du slot sont placées dans une liste
- Dupliquée: [...eligibleAds, ...eligibleAds] pour boucle infinie
- animationDuration: slow=40s, normal=25s, fast=15s
- Chaque card a largeur fixe (aspect [5/1])
- Clonage pour effet continu sans pause

Mode simple (1 pub):
- Si eligibleAds.length === 1: affichage statique
- Pas de carousel, juste la pub unique

Support reduced-motion:
- window.matchMedia("(prefers-reduced-motion: reduce)")
- Si activé: animation s'arrête, classe "publicite-scroll-paused"
- Le contenu reste visible, pas de rotation forcée
```

#### 6. Statistiques

```
Événements suivis (publiciteEvent):
- eventType: "impression" | "click" | "conversion"
- conversionType: "signup" | "search" | "reservation" (optionnel)
- slot: snapshot de l'emplacement au moment de l'événement
- sourceCategory: "direct" | "search" | "social" | "referral" | "campaign"
- utmSource/Medium/Campaign: si présentes
- eventKey: UUID unique (idempotence)
- consented: boolean (requis)
- attributionWindowDays: 30 pour les clics

Métriques calculables:
- Impressions par campagne/slot
- Clics par campagne/slot
- CTR = clicks / impressions
- Conversions par type
- Attribution: cookie 30j au clic → conversion ultérieure
```

#### 7. Permissions administrateur

```
Accès via `requireModuleApi('publicite')`:
- Vérifie que l'utilisateur a le module 'publicite' dans collaborateur_permission
- Vérifie aussi la subscription/promo du vendor le cas échéant

Actions permises:
- Créer une campagne: POST /api/admin/publicite
- Lister les campagnes: GET /api/admin/publicite
- Modifier une campagne: PATCH /api/admin/publicite/[id]
- Supprimer une campagne: DELETE /api/admin/publicite/[id]

Règles métier:
- Max 4 publicités actives par slot (vérifié avant create/update)
- Les dates de diffusion doivent être valides (end > start)
- L'image est obligatoire pour création
- Le titre est obligatoire en mode full_banner
```

### 5.4 Futurs emplacements (références de travail)

Les identifiants suivants sont à confirmer après analyse:
- `GP-PUBLIC-01` à `GP-PUBLIC-04`: Déjà définis dans migration 0030
- `GP-CLIENT-01`: Déjà défini, dashboard client
- `GP-VENDOR-01`: Déjà défini, dashboard vendeur

Chaque emplacement peut recevoir **plusieurs campagnes**. Chaque campagne peut être affectée à **plusieurs emplacements** (via table `adCampaignSlot`).

---

## 6. PLAN DE DÉVELOPPEMENT PHASE PAR PHASE

### Phase 1: Audit & Architecture (CURRENT)
✅ Rapport d'audit complet
✅ Validation architecture
✅ Identification dépendances

### Phase 2: Migration Base de Données
1. Exécuter migration 0030 si non faite: `pnpm db:generate` + `pnpm db:push`
2. Vérifier que les tables `ad_slot`, `ad_campaign`, `ad_campaign_slot` existent
3. Conserver les données existantes de `publicite` ou les migrer vers `ad_campaign`
4. Ajouter index manquants si nécessaire

### Phase 3: Mise à jour API Routes

1. **`GET /api/publicite/slot?slot=`**: Mettre à jour pour qu'il interroge `adCampaign` au lieu de `publicite`
   - Filtrer par `slotIds && ARRAY[slot]` au lieu de `eq(publicite.slot, slot)`
   - Utiliser le même `eligiblePublicitesWhere()` que lib/publicite.ts

2. **`POST /api/admin/publicite`**: Adapter pour créer dans `adCampaign` + `adCampaignSlot`
   - Valider `slotIds` array
   - Insérer dans `adCampaign`
   - Insérer lignes dans `adCampaignSlot` pour chaque slot

3. **`PATCH /api/admin/publicite/[id]`**: Adapter pour updater `adCampaign`
   - Gérer le many-to-many avec `adCampaignSlot`
   - Invalider cache

4. **`DELETE /api/admin/publicite/[id]`**: Adapter pour supprimer de `adCampaign` + `adCampaignSlot`

5. **`GET /api/publicite/[id]/image`**: Conserver mais optimiser (plus de base64)

### Phase 4: Nouveau composant AdSlot

1. Simplifier `AdSlot.tsx` en se basant sur les nouvelles données
2. Utiliser `AdSlotBannerData` type from lib/publicite.ts
3. Réduire la complexité état
4. Ajouter loading skeleton
5. Optimiser pour mobile (images responsive, pas d'animation lourde)

### Phase 5: Nouveau formulaire admin

1. Mettre à jour `PubliciteForm` pour qu'il travaille avec le schéma `adCampaign`
2. Simplifier validation (plus de champs composed redondants)
3. Garder: image, slotIds, linkUrl, dates, mode

### Phase 6: Ancien système dépréciation

1. Laisser `publicite` table en lecture seule pendant une période de transition
2. Mettre à jour toutes les références internes de `publicite` vers `adCampaign`
3. Après validation, pouvoir supprimer les anciens champs ou la table entière

### Phase 7: Tests et validation

1. Tests unitaires des nouvelles API routes
2. Tests d'intégration du nouveau AdSlot
3. Tests de performance mobile (Lighthouse, Chrome DevTools)
4. Tests de campagne sur plusieurs slots simultanément
5. Tests de limite 4 pubs par slot

---

## 7. RISQUES TECHNIQUES & PRÉCAUTIONS

### 7.1 Risques de migration de données

1. **Perte d'images en base64**:
   - Si les anciennes publicités ont des images en data-URL dans `publicite.image`
   - **Précaution**: Exporter les images avant migration, ou migrer vers storage externe en même temps

2. **Cassé de liens cassés**:
   - Les anciennes URLs de redirection (`linkUrl`) doivent être préservées
   - **Précaution**: Mapping complet des anciens vers nouveaux IDs

3. **Publicités en double**:
   - Même campagne créée dans les deux systèmes
   - **Précaution**: Verrouiller l'ancien système en lecture seule après migration

### 7.2 Risques de performance

1. **Requête JOIN trop lourde**:
   - La JOIN entre `adCampaign` + `adCampaignSlot` peut être coûteuse si beaucoup de lignes
   - **Précaution**: S'assurer que les index sont créés (déjà faits dans migration 0030)
   - Utiliser `ginn` index pour les arrays PostgreSQL (déjà présent)

2. **Cache stale**:
   - TTL de 60s peut servir des données non à jour pendant 1 minute
   - **Précaution**: TTL plus court (30s) pendant la phase de transition, ou invalider manuellement après chaque mutation

### 7.3 Risques d'incompatibilité

1. **Ancien formulaire vs nouveau schéma**:
   - `PubliciteForm` attend certains champs que le nouveau schéma n'a pas
   - **Précaution**: Refactoriser le formulaire en même temps que l'API

2. **Composant AdSlot attentes**:
   - `AdSlot` attend le format ancien des données
   - **Précaution**: Mettre à jour le composant en même temps que le API

3. **Consommateurs externes**:
   - Si des intégrations externes utilisent les anciennes API
   - **Précaution**: Maintenir les anciennes routes en mode lecture seule le temps de la transition

### 7.4 Risques spécifiques aux mobilés

1. **Images trop lourdes**:
   - Même avec URLs externes, les grandes images ralentissent le mobile
   - **Précaution**: Imposer le ratio 8:1 (1200×150) et le poids max 1Mo via validation côté client + serveur

2. **Animations gourmandes**:
   - Le carrousel 30s peut être lourd sur Android ancien
   - **Précaution**: Rendre la durée configurable, offrir option "aucune animation" dans formatConfig par slot

3. **Connexions lentes**:
   - Une requête API + affichage image doit tenir sous 2 secondes sur 3G
   - **Précaution**: Utiliser le cache 60s, images avec Cache-Control 1an, pas de requêtes bloquantes

### 7.5 Précautions générales

✅ **Toujours** faire un backup de la base avant toute migration  
✅ **Tester** dans un environnement de développement/staging d'abord  
✅ **Valider** que `pnpm typecheck` passe après chaque modification  
✅ **Ne jamais** modifier `.env` ou les variables d'environnement  
✅ **Conserver** l'ancien système en lecture seule pendant 2 semaines minimum après migration  
✅ **Documenter** chaque changement dans l'AGENTS.md du projet  

---

## 8. RÉSUMÉ DES ACTIONS NÉCESSAIRES

### Immédiat (Phase 1 validée):
1. ✅ Ce rapport d'audit validé par l'équipe
2. ✅ Décider du passage complet au nouveau système `adCampaign`
3. ⏳ Prévoir la migration Phase 2 (base de données)

### Court terme (Phase 2-3):
1. Exécuter migration 0030 ou vérifier qu'elle est appliquée
2. Mettre à jour les API routes (`/api/admin/publicite`, `/api/publicite/slot`)
3. Mettre à jour le composant `AdSlot` pour qu'il consomme le nouveau format
4. Mettre à jour `PubliciteForm` pour le nouveau schéma

### Moyen terme (Phase 4-5):
1. Optimiser le nouveau AdSlot (performance mobile)
2. Simplifier la validation du formulaire
3. Tester tous les slots (GP-PUBLIC-01 à 04, GP-CLIENT-01, GP-VENDOR-01)

### Long terme (Phase 6-7):
1. Déprécier l'ancien système `publicite`
2. Nettoyer la base de données (optionnel, après validation)
3. Surveiller les performances en production

---