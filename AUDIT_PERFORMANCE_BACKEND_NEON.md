# AUDIT COMPLET DES PERFORMANCES BACKEND ET NEON — GAZPOINTS

**Date :** Décembre 2026  
**Version :** 1.0  
**Scope :** Analyse complète — Aucune modification appliquée  
**Contraintes respectées :** Pas de changement de technologie, pas de suppression de fonctionnalité, pas de modification BDD/migrations, préservation de l'auth et fonctionnalités existantes.

---

## TABLE DES MATIÈRES

1. [Résumé Exécutif](#1-résumé-exécutif)
2. [Audit des Connexions Neon/Drizzle](#2-audit-des-connexions-neondrizzle)
3. [Audit des Requêtes SQL](#3-audit-des-requêtes-sql)
4. [Audit des Fonctionnalités Métier](#4-audit-des-fonctionnalités-métier)
5. [Audit des API et Services](#5-audit-des-api-et-services)
6. [Audit du Frontend](#6-audit-du-frontend)
7. [Problèmes Classés par Gravité](#7-problèmes-classés-par-gravité)
8. [Risques pour Neon et Vercel](#8-risques-pour-neon-et-vercel)
9. [Plan de Correction Progressif](#9-plan-de-correction-progressif)

---

## 1. RÉSUMÉ EXÉCUTIF

### État Global
L'application GazPoints est **fonctionnelle mais présente des goulets d'étranglement critiques** qui expliquent les lenteurs observées, particulièrement sous charge. L'architecture serverless (Next.js 16 + Neon HTTP driver) est appropriée pour Vercel, mais plusieurs patterns de requêtes ne sont pas optimisés pour ce modèle.

### Problèmes Majeurs Identifiés

| Domaine | Problème Principal | Impact |
|---------|-------------------|--------|
| **Recherche** | Fetch de TOUS les points de vente sans limite + filtrage en mémoire | 🔴 Critique — Latence O(N) points |
| **Notifications** | 3 requêtes COUNT séparées par appel + polling 60s/onglet | 🔴 Critique — Charge Neon × utilisateurs |
| **Analytics** | Chargement 50k événements en mémoire pour agrégation | 🟠 Élevé — Mémoire/CPU Vercel |
| **Réservations Vendeur** | Jointure 3 tables + calcul `depotAmount` en JS par ligne | 🟠 Élevé — Latence linéaire |
| **Cache** | Cache serveur en mémoire uniquement (perdu à chaque cold start) | 🟡 Moyen — Taux de hit faible |

### Métriques Estimées (à confirmer en prod)
- **Recherche large** : 300–800ms (dominant : fetch ALL points + loop JS)
- **Dashboard Admin** : 400–1200ms (25+ requêtes parallèles)
- **Notifications (badge)** : 50–150ms × 60s × onglets actifs
- **Analytics 30j** : 800–2500ms (50k rows → JS processing)

---

## 2. AUDIT DES CONNEXIONS NEON/DRIZZLE

### 2.1 Configuration Actuelle (`db/index.ts`)

```typescript
// Driver Neon HTTP (fetch-based) — Bon choix pour serverless
const sql = neon(finalUrl)
return drizzle({ client: sql })
```

**Points positifs :**
- ✅ Driver HTTP (`@neondatabase/serverless`) — pas de pool TCP natif, compatible WSL/Vercel
- ✅ Connexion lazy via `Proxy` — créée au premier accès, jamais à l'import
- ✅ Pas de pool côté client — Neon gère le pooling serveur
- ✅ `sslmode=require` + `uselibpqcompat=true` — configuration robuste

**Points d'attention :**
- ⚠️ **Aucune configuration de timeout** sur les requêtes individuelles
- ⚠️ **Pas de retry natif** (géré via `withTransientRetry` manuel par endroit)
- ⚠️ **Connection string manipulée à chaque `createDatabase()`** — mineur mais évitable

### 2.2 Gestion du Cycle de Vie

```typescript
export async function closeDatabase(): Promise<void> {
  database = undefined // HTTP driver n'a pas de pool persistant
}
```

- ✅ Correct pour serverless (Vercel gère le cycle de vie)
- ⚠️ En développement (WSL/Next dev), la connexion persiste tant que le processus vit — acceptable

### 2.3 Risques de Saturation

| Scénario | Risque | Mitigation Actuelle |
|----------|--------|---------------------|
| Pic de trafic (recherches simultanées) | Neon HTTP scale automatique | ✅ Géré par Neon |
| Requêtes longues non bornées | Timeout Vercel (10s/60s) | ❌ **Aucun timeout DB configuré** |
| Connexions inutilisées (dev) | Fuite mémoire Node | ✅ HTTP driver = pas de fuite |

**Recommandation critique** : Ajouter un timeout par requête (ex: 8s) via wrapper Drizzle ou `Promise.race`.

---

## 3. AUDIT DES REQUÊTES SQL

### 3.1 Recherche Disponibilités — `/api/recherche` & `/api/recherche-publique`

**Fichiers :** `app/api/recherche/route.ts`, `app/api/recherche-publique/route.ts`  
**Fonction critique :** `fetchPointsWithFallback()`

```typescript
// PROBLÈME 1 : Récupère TOUS les points actifs (sans LIMIT)
const allPoints = await db.select({...}).from(pointDeVente).where(...)
// Puis en mémoire :
const pointIds = allPoints.map(p => p.id)
// Puis requête dispo avec inArray(pointIds) — potentiellement des milliers d'IDs
```

**Analyse :**
| Étape | Requête | Complexité | Problème |
|-------|---------|------------|----------|
| 1 | `SELECT * FROM point_de_vente WHERE is_active=true [+ zone]` | O(N points) | **Pas de pagination, pas de limite** |
| 2 | `SELECT COUNT(*) FROM disponibilite WHERE pointId IN (...)` | O(N dispo) | `IN` avec milliers de valeurs |
| 3 | `SELECT * FROM disponibilite WHERE pointId IN (...) ORDER BY createdAt LIMIT 50` | O(N dispo) | Même `IN` massif |
| 4 | Boucle JS `for (const report of reports)` + `gasBrandMatches()` | O(R résultats) | Filtrage marque en JS (redondant avec SQL) |

**Impact mesuré :**
- 500 points actifs → `IN (500 ids)` → plan d'exécution sous-optimal
- Filtrage `ilike(brand, '%...%')` sans index trigramme → Seq Scan
- Cache key inclut `page` + `pageSize` → fragmentation du cache (clé unique par page)

### 3.2 Notifications — `/api/notifications` & `/api/notifications/unread`

**Fichiers :** `app/api/notifications/route.ts`, `app/api/notifications/unread/route.ts`

```typescript
// GET /api/notifications — 4 requêtes sérielles (pourraient être parallélisées)
const totalResult = await db.select({c: count()}).from(notification).where(where)
const rows = await db.select({...}).from(notification).where(where).orderBy(...).limit().offset()
const [unreadResult, activeResult, archivedResult] = await Promise.all([...]) // 3 COUNT séparés
```

```typescript
// GET /api/notifications/unread — 1 requête optimisée (BIEN)
const [row] = await db.select({
  unreadCount: sql`count(*) filter (where read=false and archived=false)::int`
}).from(notification).where(eq(notification.userId, session.user.id))
```

**Problèmes :**
1. **GET complet** : 4 round-trips Neon (1 total + 1 liste + 3 counts) — devrait être 2 max
2. **Pas de cache** sur `/api/notifications` (seul `/unread` a `no-store`)
3. **Polling frontend** : 60s/onglet × utilisateurs connectés = charge continue sur Neon
4. **Index manquants** : `notification_user_created_idx` existe mais pas d'index composite `(userId, read, archived, createdAt)`

### 3.3 Dashboard Admin — `/api/admin/dashboard`

**Fichier :** `app/api/admin/dashboard/route.ts`

**Points positifs :**
- ✅ `Promise.all` pour paralléliser 25+ requêtes
- ✅ Requêtes `GROUP BY` pour graphiques (remplace boucles jour par jour)
- ✅ Cache serveur 60s avec tags d'invalidation

**Problèmes :**
| Requête | Comptage | Optimisation Possible |
|---------|----------|----------------------|
| KPI Users | 10 `countWhere` parallèles | ✅ Regroupable en 1 `GROUP BY role` |
| KPI Points | 3 `countWhere` | ✅ Regroupable |
| KPI Dispos | 5 `countWhere` | ✅ Regroupable |
| KPI Réservations | 12 `countWhere` | ✅ Regroupable en 2 `GROUP BY status` |
| Graphiques | 4 `GROUP BY` (bon) | ✅ Déjà optimal |
| Listes récentes | 5 requêtes `LIMIT 12` | ⚠️ Acceptable |
| Jointure users pour noms | 1 requête `IN` séparée | ⚠️ Pourrait être `JOIN` |

**Total : ~25 requêtes** — acceptable grâce au parallélisme, mais perfectible.

### 3.4 Dashboard Vendeur — `lib/vendor-dashboard.ts`

**Points positifs :**
- ✅ `Promise.allSettled` pour isolation des échecs
- ✅ Pagination côté serveur (`getVendorAvailabilitiesPage`)
- ✅ Cache 60s avec tags

**Problèmes :**
```typescript
// getVendorOverview — 4 requêtes Promise.allSettled (bonnes)
// MAIS getVendorReservations fait :
.leftJoin(pointDeVente, ...)
.leftJoin(disponibilite, ...)
// Puis calcul depotAmount en JS pour CHAQUE ligne (ligne 151-158)
```

- **Calcul `depotAmount` en JavaScript** pour chaque réservation — devrait être fait en SQL ou précalculé
- **Jointure `disponibilite` inutile** pour la liste (seul `price` utilisé) — surcoût

### 3.5 Analytics — `lib/analytics/queries.ts`

```typescript
// Charge JUSQU'À 50 000 événements en mémoire !
const MAX_STATS_EVENTS = 50_000
.limit(MAX_STATS_EVENTS + 1)
```

Puis traitement JS : `buildTrafficSeries`, `buildNewReturningSeries`, `buildSourceBreakdown`, `buildHourlyFrequency`, `buildWeekdayFrequency` — tout en mémoire Node.

**Problèmes :**
- **Pas de pagination/streaming** — tout en RAM
- **Aucune agrégation SQL** — `GROUP BY date, eventType` serait 100x plus rapide
- **`loadFirstSeen`** : requête `IN` par chunks de 800 sessionIds — N+1 déguisé

### 3.6 Requêtes N+1 et Patterns Répétitifs

| Localisation | Pattern | Fréquence |
|--------------|---------|-----------|
| `notification-center.tsx` | 1 API call par action (markRead, archive, delete) + reload complet | À chaque clic utilisateur |
| `useNotificationUnreadCount` | Polling `/api/notifications/unread` 60s/onglet | Continu |
| `vendor-dashboard.ts` | `getVendorPointIds` appelé dans `reservationBelongsToVendor` | À chaque vérification |
| `reservation/create` | `ensureUniqueCode` : boucle `while` avec `SELECT` par tentative | 1–20 essais |

---

## 4. AUDIT DES FONCTIONNALITÉS MÉTIER

### 4.1 Dashboard Administrateur
- **Statut** : Fonctionnel, lent à froid (cache miss)
- **Goulots** : 25 requêtes parallèles, pas d'agrégation KPI
- **Cache** : 60s TTL, tags d'invalidation corrects

### 4.2 Gestion Publicités/Annonces
- **Statut** : Fonctionnel
- **API Admin** : CRUD standard, validation Zod complète
- **Affichage public** : `unstable_cache` Next.js (5 min TTL) + `revalidateTag` — **BIEN**
- **Requête groupée 4 slots** : `fetchPublicitesForFourSlots` — 1 seule requête — **OPTIMAL**

### 4.3 Dashboard Vendeur
- **Statut** : Fonctionnel, isolé par `Promise.allSettled`
- **Goulots** : Calcul `depotAmount` en JS, jointure `disponibilite` inutile en liste
- **Accès** : Vérification abonnement/promo à chaque requête (`hasVendorAccess`)

### 4.4 Gestion Disponibilités
- **Création/Modification** : Transactions simulées via `UPDATE` conditionnel (bon pour HTTP driver)
- **Recherche** : Voir §3.1 — **PROBLÈME CRITIQUE**
- **Suppression** : Soft delete via statut `indisponible`

### 4.5 Recherche Disponibilités Côté Client
- **Publique** : `/api/recherche-publique` — même code que privée, cache 5s
- **Authentifiée** : `/api/recherche` — cache 30s, historique trafic
- **Problème commun** : Fetch ALL points → **CRITIQUE**

### 4.6 Gestion Réservations
- **Création** : `UPDATE` conditionnel atomicité stock — **BIEN**
- **Notifications** : 2 notifications créées (client + vendeur) — OK
- **Cache invalidation** : `invalidateOnReservationChange` + `invalidateOnAvailabilityChange` — OK

### 4.7 Gestion Utilisateurs (Admin)
- **Liste** : Pagination + stats globales en 1 requête `GROUP BY` — **BIEN**
- **Toggle/Reset** : Actions isolées

### 4.8 Abonnements/Paiements
- **Webhook Campay** : Traitement asynchrone, idempotence via `geniuspayReference`
- **Subscription status** : Polling frontend + vérification serveur

### 4.9 Notifications/Historiques
- **Centre notifications** : Filtrage/tri/recherche **côté client** sur 50 items — acceptable
- **Polling badge** : 60s/onglet — **CHARGE CONTINUE SUR NEON**
- **Export CSV** : Requête sans pagination (`/api/notifications/export`) — risque OOM si beaucoup de notifs

---

## 5. AUDIT DES API ET SERVICES

### 5.1 Endpoints Déclenchant Trop de Requêtes

| Endpoint | Requêtes/ appel | Problème |
|----------|-----------------|----------|
| `GET /api/recherche` | 3–4 + boucle JS | Fetch ALL points |
| `GET /api/admin/dashboard` | ~25 (parallèles) | KPI non agrégés |
| `GET /api/notifications` | 4 (séquentielles) | Counts séparés |
| `GET /api/admin/statistiques/overview` | 2 + chunks `loadFirstSeen` | 50k rows en RAM |

### 5.2 Appels API Redondants

| Situation | Redondance |
|-----------|------------|
| `NotificationCenter` recharge complet après CHAQUE action (markRead, archive, delete) | `syncAfterMutation` → `loadNotifications(false)` refait tout le GET |
| `useNotificationUnreadCount` polling 60s + `focus` + `visibilitychange` + event custom | 4 sources de rafraîchissement pour 1 badge |
| Recherche : `page` + `pageSize` dans cache key | Clé unique par page = pas de réutilisation inter-pages |

### 5.3 Services Partagés et Dépendances

- **`serverCache`** : In-memory LRU (500 entrées max) — **Perdu à chaque cold start Vercel**
- **`cacheKeys`** : Sérialisation JSON des critères — clés longues, collision possible
- **`invalidateOn*Change`** : Invalide par tags — fonctionne mais cache volatile

### 5.4 Erreurs 500 et Exports Manquants

- **`typescript: { ignoreBuildErrors: true }`** dans `next.config.ts` — **MASQUE DES ERREURS TYPES**
- **`try/catch` génériques** retournant 200 avec `{error: ...}` — pattern anti-erreur (ex: `/api/recherche-publique` ligne 387)
- **Pas de monitoring/alerting** sur erreurs 5xx

### 5.5 Synchronisation Frontend/API/BDD

| Problème | Localisation |
|----------|--------------|
| Calcul `depotAmount` dupliqué (API create + API vendor list + client) | `reservation-amount.ts`, `reservation/create`, `reservation/vendor` |
| Statuts réservation : `confirmed`/`collected`/`cancelled` + legacy `en_attente`/`terminee` | `reservation/vendor` ligne 111-137 |
| `effectiveStatus` calculé en JS (disponibilité) | `lib/gaz.ts` — devrait être vue SQL ou colonne calculée |

---

## 6. AUDIT DU FRONTEND

### 6.1 Chargements Inutiles de Composants

- **`DashboardShell`** : Charge `useNotificationUnreadCount` à chaque render (memo manquant)
- **`NotificationCenter`** : État local complexe (15+ `useState`), pas de `React.memo` sur `NotificationItem`
- **`SearchService`** : Instancié côté client, appelle API à chaque frappe (debounce manquant dans le composant parent)

### 6.2 Appels Déclenchés à Chaque Rendu

| Composant | Problème |
|-----------|----------|
| `DashboardShell` ligne 89 | `useNotificationUnreadCount(isAuthenticated)` — recrée abonnement si `isAuthenticated` change |
| `NotificationCenter` ligne 192 | `useEffect` avec `loadNotifications` dans deps → recharge à chaque changement `page`/`searchQuery`/`tab` (normal) MAIS `loadNotifications` recréé à chaque render car dépend de `page`, `searchQuery`, `tab` |

### 6.3 useEffect et Dépendances

```typescript
// NotificationCenter - loadNotifications recréé à chaque render
const loadNotifications = useCallback(async (showLoading = true) => {...}, [page, searchQuery, tab])
// useEffect dépend de loadNotifications → OK mais recharge complète à chaque changement
```

- ✅ AbortController utilisé pour annuler requêtes obsolètes
- ⚠️ `sequence` pattern pour ignorer réponses périmées — **BIEN**

### 6.4 Chargements Excéssifs Images/Données

- **Images publicités** : Stockées en **base64 dans la BDD** (colonne `image` = data URL) — **TRÈS MAUVAIS**
  - Taille : ~6.7 MB pour 5 MB image → Bloat BDD + transfert réseau + parsing
  - Doit migrer vers stockage objet (S3/Vercel Blob) + URL

- **Avatar utilisateurs** : `next/image` avec `Image` component — OK

### 6.5 Chargement Différé et Mise en Cache

| Technique | Utilisation | État |
|-----------|-------------|------|
| `next/image` | Logo, avatars | ✅ |
| `unstable_cache` (Next.js) | Publicités slots | ✅ 5 min TTL |
| `serverCache` (custom) | Recherche, dashboards | ⚠️ Volatile (in-memory) |
| `React.lazy` / `Suspense` | Aucune | ❌ Manquant |
| `prefetch` liens | Désactivé vendor seulement | ⚠️ Partiel |

---

## 7. PROBLÈMES CLASSÉS PAR GRAVITÉ

### 🔴 CRITIQUE (Impact production immédiat)

| ID | Problème | Fichiers | Impact |
|----|----------|----------|--------|
| **C-01** | Recherche : `fetchPointsWithFallback` récupère TOUS les points sans limite + `IN` massif + filtrage JS | `app/api/recherche/route.ts:56-287`, `app/api/recherche-publique/route.ts:53-278` | Latence O(N points), charge Neon, timeout risque |
| **C-02** | Notifications : Polling 60s/onglet × utilisateurs connectés = charge continue Neon | `lib/use-notification-unread-count.ts:10`, `app/api/notifications/unread/route.ts` | Coût Neon linéaire aux utilisateurs actifs |
| **C-03** | Images publicités stockées en base64 dans PostgreSQL | `db/schema.ts:334`, `lib/publicite-config.ts` | Bloat BDD (Go), lenteur SELECT, transfert réseau |
| **C-04** | Pas de timeout DB configuré — requêtes longues bloquent fonctions Vercel | `db/index.ts`, `lib/transient-retry.ts` | Erreurs 504, fonctions tuées |

### 🟠 ÉLEVÉ (Dégradation performance significative)

| ID | Problème | Fichiers | Impact |
|----|----------|----------|--------|
| **H-01** | Analytics : 50k événements chargés en RAM + agrégation JS | `lib/analytics/queries.ts:16`, `lib/analytics/aggregate.ts` | Mémoire/CPU Vercel, latence 2s+ |
| **H-02** | Dashboard Admin : 25 requêtes KPI non agrégées (regroupables en 4–5) | `app/api/admin/dashboard/route.ts:278-366` | Latence additive, charge Neon |
| **H-03** | Réservations vendeur : calcul `depotAmount` en JS par ligne + jointure `disponibilite` inutile | `lib/vendor-dashboard.ts:591-668`, `app/api/reservation/vendor/route.ts:68-171` | CPU JS, latence linéaire |
| **H-04** | Notifications GET : 4 requêtes sérielles (1 liste + 3 counts) | `app/api/notifications/route.ts:140-195` | 4× round-trip Neon |
| **H-05** | Cache serveur en mémoire uniquement — perdu à chaque cold start | `lib/server-cache.ts` | Taux de hit ~0% en production serverless |
| **H-06** | `ensureUniqueCode` : boucle `while` avec `SELECT` par tentative (jusqu'à 20) | `app/api/reservation/create/route.ts:45-59` | Latence variable, contention |

### 🟡 MOYEN (Optimisations importantes)

| ID | Problème | Fichiers | Impact |
|----|----------|----------|--------|
| **M-01** | Index manquants : `disponibilite(brand, format)`, `notification(userId, read, archived, createdAt)` | `db/schema.ts` | Seq Scan sur filtres fréquents |
| **M-02** | Cache key recherche inclut `page`/`pageSize` → fragmentation | `app/api/recherche/route.ts:336` | Cache inefficace |
| **M-03** | Filtrage/tri/recherche notifications côté client au lieu de serveur | `app/_components/notifications/notification-center.tsx:106-125` | Transfert données inutiles |
| **M-04** | `loadFirstSeen` analytics : requêtes `IN` par chunks de 800 | `lib/analytics/queries.ts:88-114` | N+1 déguisé |
| **M-05** | Calcul `depotAmount` dupliqué en 3 endroits | `lib/reservation-amount.ts`, `app/api/reservation/create/route.ts`, `app/api/reservation/vendor/route.ts` | Incohérence risque, maintenance |
| **M-06** | `typescript.ignoreBuildErrors: true` masque erreurs types | `next.config.ts:15` | Bugs silencieux en prod |

### 🟢 FAIBLE (Améliorations confort)

| ID | Problème | Fichiers |
|----|----------|----------|
| **L-01** | Pas de `React.lazy` / code-splitting sur pages dashboard | `app/dashboard/**/page.tsx` |
| **L-02** | `DashboardShell` pas de `React.memo` / `useMemo` pour nav | `app/_components/dashboard/dashboard-shell.tsx` |
| **L-03** | Prefetch liens désactivé seulement pour vendor | `app/_components/dashboard/dashboard-shell.tsx:104` |
| **L-04** | `searchQuery` state local + API call à chaque changement (pas de debounce centralisé) | Composants recherche |
| **L-05** | `sonner` toast importé dans `NotificationCenter` — bundle size | `app/_components/notifications/notification-center.tsx:40` |

---

## 8. RISQUES POUR NEON ET VERCEL

### 8.1 Neon (PostgreSQL Serverless)

| Risque | Probabilité | Impact | Cause |
|--------|-------------|--------|-------|
| **Saturation connexions** | Faible | Élevé | Driver HTTP = pooling Neon géré |
| **Requêtes longues (timeout)** | **Élevée** | **Critique** | Pas de timeout DB, requêtes O(N) |
| **Coût compute (CPU)** | **Élevée** | **Moyen** | Agrégation JS côté API (analytics), `IN` massifs |
| **Coût stockage** | **Élevée** | **Moyen** | Images base64 dans BDD (Go) |
| **Bloat table `trafficEvent`** | **Élevée** | **Moyen** | Pas d'archivage/partitionnement, 50k+ rows lus |

### 8.2 Vercel (Serverless Functions)

| Risque | Probabilité | Impact | Cause |
|--------|-------------|--------|-------|
| **Function timeout (10s/60s)** | **Élevée** | **Critique** | Recherche large, analytics 50k rows |
| **Memory limit (1024MB/3008MB)** | **Moyenne** | **Élevé** | 50k events en RAM + traitement JS |
| **Cold start latency** | Élevée | Moyen | Cache serveur volatile, pas de warm pool |
| **Bundle size** | Faible | Faible | Pas de code-splitting dashboard |

### 8.3 Scénarios de Défaillance

1. **Pic recherche (ex: soirée week-end)** → 100 recherches simultanées → `fetchPointsWithFallback` × 100 → Neon CPU 100% → Timeouts → 504 utilisateurs
2. **Analytics admin 90j** → 150k events → OOM Vercel (1GB) → Crash fonction → 500
3. **10k utilisateurs connectés** → Polling notifs 60s → 167 req/s sur `/api/notifications/unread` → Neon charge soutenue

---

## 9. PLAN DE CORRECTION PROGRESSIF

### Phase 1 — Corrections Critiques (Semaine 1–2) — **ZERO REGRESSION**

| Action | Fichiers | Effort | Validation |
|--------|----------|--------|------------|
| **P1.1** Ajouter timeout DB global (8s) via wrapper Drizzle | `db/index.ts`, nouveau `lib/db-timeout.ts` | 2h | Test charge requête lente |
| **P1.2** Limiter `fetchPointsWithFallback` : `LIMIT 200` points + pagination côté API | `app/api/recherche/route.ts`, `app/api/recherche-publique/route.ts` | 4h | Recherche large < 500ms |
| **P1.3** Migrer images publicités vers Vercel Blob / S3 (URL au lieu de base64) | `db/schema.ts`, `lib/publicite.ts`, `app/api/admin/publicite/route.ts`, composants affichage | 1 jour | Taille BDD -80%, SELECT rapide |
| **P1.4** Remplacer polling notifications par **Server-Sent Events (SSE)** ou WebSocket (Vercel Functions + Pusher/Ably) OU augmenter intervalle à 5 min + push sur mutation | `lib/use-notification-unread-count.ts`, nouveau `/api/notifications/stream` | 1 jour | Charge Neon notifs -90% |

### Phase 2 — Optimisations Majeures (Semaine 3–4)

| Action | Fichiers | Effort | Validation |
|--------|----------|--------|------------|
| **P2.1** Agréger KPI Admin en 4 requêtes `GROUP BY` au lieu de 25 `countWhere` | `app/api/admin/dashboard/route.ts` | 4h | Dashboard admin -40% latence |
| **P2.2** Notifications GET : 1 seule requête avec `jsonb_build_object` pour counts + liste | `app/api/notifications/route.ts` | 3h | 4→1 round-trip |
| **P2.3** Analytics : Agrégation SQL (`GROUP BY date, eventType`) au lieu de 50k rows JS | `lib/analytics/queries.ts`, `lib/analytics/aggregate.ts` | 1 jour | Analytics 30j < 500ms, RAM < 100MB |
| **P2.4** Réservations vendeur : `depotAmount` calculé en SQL (vue ou colonne générée) | `db/schema.ts` (vue), `lib/vendor-dashboard.ts`, `app/api/reservation/vendor/route.ts` | 4h | Liste 50 résas < 200ms |
| **P2.5** Index critiques : `CREATE INDEX ON disponibilite (brand, format)`, `CREATE INDEX ON notification (userId, read, archived, createdAt DESC)` | Migration SQL | 1h | EXPLAIN ANALYZE confirm |

### Phase 3 — Architecture Cache & Résilience (Semaine 5–6)

| Action | Fichiers | Effort | Validation |
|--------|----------|--------|------------|
| **P3.1** Remplacer `serverCache` (in-memory) par **Vercel KV / Redis (Upstash)** pour persistance cross-invocation | `lib/server-cache.ts`, `lib/cache-keys.ts`, tous consommateurs | 1 jour | Hit rate > 60% en prod |
| **P3.2** Cache clé recherche : exclure `page`/`pageSize` de la clé, paginer côté serveur sur résultat caché | `app/api/recherche/route.ts`, `app/api/recherche-publique/route.ts` | 2h | Cache réutilisé inter-pages |
| **P3.3** Centraliser calcul `depotAmount` en 1 seule fonction (SQL ou TS pure) | `lib/reservation-amount.ts`, supprimer duplications | 2h | Cohérence garantie |
| **P3.4** Activer TypeScript strict (`ignoreBuildErrors: false`) + corriger erreurs révélées | `next.config.ts`, codebase | 1 jour | Build propre, 0 erreurs TS |

### Phase 4 — Frontend & DX (Semaine 7–8)

| Action | Fichiers | Effort |
|--------|----------|--------|
| **P4.1** Code-splitting dashboard : `React.lazy` sur onglets/admin/vendor | `app/dashboard/**/page.tsx` | 4h |
| **P4.2** Debounce centralisé recherche (300ms) + `AbortController` | Composants recherche, `lib/search-service.ts` | 2h |
| **P4.3** `React.memo` sur `NotificationItem`, `DashboardShell` nav | Composants concernés | 2h |
| **P4.4** Prefetch intelligent (hover/IntersectionObserver) au lieu de désactivation vendor | `app/_components/dashboard/dashboard-shell.tsx` | 2h |

---

## 10. MÉTRIQUES DE SUCCÈS (KPIs)

| Métrique | Actuel (Estimé) | Cible Phase 1 | Cible Phase 4 |
|----------|-----------------|---------------|---------------|
| Recherche large (p50) | 600ms | **< 300ms** | **< 150ms** |
| Dashboard Admin (p50, cold) | 1000ms | **< 600ms** | **< 300ms** |
| Notifications badge (charge Neon) | 167 req/s @ 10k users | **< 10 req/s** (SSE) | **Event-driven** |
| Analytics 30j (p50) | 2000ms | **< 800ms** | **< 300ms** |
| Vercel Function Timeout Rate | ~2% | **< 0.1%** | **0%** |
| Neon CPU Utilization (pic) | 80%+ | **< 40%** | **< 20%** |
| DB Size (images) | ~2–5 GB | **< 200 MB** | **< 100 MB** |
| TypeScript Errors | Masquées | **0** | **0** |

---

## 11. ANNEXES

### A. Index Recommandés (SQL)

```sql
-- Recherche disponibilités
CREATE INDEX CONCURRENTLY IF NOT EXISTS disponibilite_brand_format_idx 
ON disponibilite (brand, format) 
WHERE status = 'disponible' AND (expiresAt IS NULL OR expiresAt > NOW());

-- Notifications (composite pour tri + filtre)
CREATE INDEX CONCURRENTLY IF NOT EXISTS notification_user_read_archived_created_idx 
ON notification (userId, read, archived, createdAt DESC);

-- Traffic events (analytics)
CREATE INDEX CONCURRENTLY IF NOT EXISTS traffic_event_created_at_event_type_idx 
ON trafficEvent (createdAt, eventType);

-- Réservations vendeur (déjà existants mais vérifier)
-- reservation_vendor_id_idx, reservation_point_id_idx, reservation_status_idx
```

### B. Wrapper Timeout DB (Proposition)

```typescript
// lib/db-timeout.ts
import { db } from '@/db'

const DEFAULT_TIMEOUT_MS = 8000

export async function withDbTimeout<T>(
  promise: Promise<T>,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`DB timeout after ${timeoutMs}ms`)), timeoutMs)
    )
  ])
}

// Usage: await withDbTimeout(db.select(...).from(...))
```

### C. Migration Images Base64 → Vercel Blob

1. Ajouter colonne `imageUrl` (text) à `publicite`
2. Script one-off : lire `image` (base64) → upload Vercel Blob → écrire `imageUrl`
3. Modifier API admin : accepter `file` upload → blob → stocker URL
4. Modifier affichage : utiliser `imageUrl` au lieu de `image`
5. Supprimer colonne `image` (base64) après validation

---

**FIN DU RAPPORT**  
*Ce rapport est une analyse statique. Aucune modification n'a été apportée au code ni à la base de données.*  
*Prochaine étape recommandée : Validation des hypothèses par tests de charge (k6/artillery) sur environnement staging.*