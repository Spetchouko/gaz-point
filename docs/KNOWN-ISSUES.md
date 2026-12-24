# Known Issues Registry — GazPoints

**Last Updated:** 2026-12-05  
**Source:** Performance audit, lint output, TypeScript audit, build logs

---

## Critical (Production Impact)

### C-01: Search API Loads ALL Points Without Limit
**File:** `app/api/recherche/route.ts:56-287`, `app/api/recherche-publique/route.ts:53-278`  
**Function:** `fetchPointsWithFallback()`  
**Problem:** Fetches all active points (`SELECT * FROM point_de_vente WHERE is_active=true`), builds `IN` clause with thousands of IDs, filters in JavaScript.  
**Impact:** O(N) memory/latency, Neon CPU spike, timeout risk at scale.  
**Fix:** Add `LIMIT` to points query, push brand/format filters to SQL, paginate at database level.  
**Status:** ⬜ Open  
**Load Test:** `load-test/scenarios/01-search-public.js`, `02-search-auth.js`

### C-02: Notifications Badge Polling Creates Sustained Neon Load
**File:** `lib/use-notification-unread-count.ts:10` (60s interval)  
**Endpoint:** `GET /api/notifications/unread`  
**Problem:** 60s polling × active tabs = ~170 req/s at 10k concurrent users. Continuous load on Neon.  
**Impact:** Unnecessary Neon compute cost, function invocations, connection churn.  
**Fix:** Replace with Server-Sent Events (SSE) or WebSocket; or increase to 5min + push on mutation.  
**Status:** ⬜ Open  
**Load Test:** `load-test/scenarios/03-notifications-badge.js`

### C-03: Images Stored as Base64 in PostgreSQL
**File:** `db/schema.ts:334` (column `image` on `publicite` table)  
**Problem:** Advertisement images stored as data URLs (~6.7MB per 5MB image). Bloats database, slows SELECT, increases backup size, network egress.  
**Impact:** Database bloat (GBs), slow queries, higher Neon storage cost.  
**Fix:** Migrate to Vercel Blob / S3, store URL in `imageUrl` column, remove `image` column.  
**Status:** ⬜ Open  
**Related:** `lib/publicite-config.ts`, `app/api/admin/publicite/route.ts`

### C-04: No Database Query Timeout Configured
**File:** `db/index.ts`  
**Problem:** Neon HTTP driver has no per-query timeout. Long queries block Vercel functions (10s/60s limit).  
**Impact:** Function timeouts (504), hung requests, cascade failures.  
**Fix:** Add wrapper `withDbTimeout(promise, 8000ms)` around all Drizzle queries.  
**Status:** ⬜ Open  
**Related:** `lib/transient-retry.ts`

---

## High (Feature Degradation)

### H-01: TypeScript Errors Masked by ignoreBuildErrors
**File:** `next.config.ts:15` (`typescript: { ignoreBuildErrors: true }`)  
**Evidence:** `tsc-audit.txt` shows 40+ JSX/syntax errors in admin pages:
- `app/dashboard/admin/collaborateurs/page.tsx` — 15+ errors (unclosed tags, syntax)
- `app/dashboard/admin/points-de-vente/page.tsx` — 15+ errors
- `app/dashboard/admin/publicite/page.tsx` — 5 errors
- `app/dashboard/admin/vendeurs/page.tsx` — 1 error
- `app/dashboard/admin/analytics/page.tsx` — 1 error  
**Impact:** Build succeeds but code is broken. Real errors hidden.  
**Fix:** Fix all TypeScript errors, then remove `ignoreBuildErrors: true`.  
**Status:** ⬜ Open  
**Priority:** Must fix before any other TypeScript work.

### H-02: React Hooks Violations — setState in useEffect
**Files:** 6 components call `setState` synchronously in `useEffect`:
1. `app/_components/action-feedback.tsx:40` — `useLang` called conditionally
2. `app/_components/admin-dashboard-sections.tsx:30` — `setMounted(true)`
3. `app/_components/dashboard-section.tsx:30` — `setMounted(true)`
4. `app/_components/lang-provider.tsx:21` — `setLangState(raw)`
5. `app/_components/navigation-loader.tsx:12` — `setLoading(true)`
6. `app/_components/pwa-install-prompt.tsx:18` — `setIsStandalone(standalone)`
7. `app/_components/theme-provider.tsx:20` — `setThemeState(raw)`  
**Impact:** Cascading renders, hydration mismatches, performance degradation.  
**Fix:** Use `useLayoutEffect` for DOM measurements, or initialize state from localStorage directly, or use `useSyncExternalStore`.  
**Status:** ⬜ Open  
**Lint Rule:** `react-hooks/set-state-in-effect` (error)

### H-03: Analytics Loads 50k Events in RAM
**File:** `lib/analytics/queries.ts:16` (`MAX_STATS_EVENTS = 50_000`)  
**Problem:** Fetches 50k `trafficEvent` rows, processes in JavaScript (`buildTrafficSeries`, `buildNewReturningSeries`, etc.).  
**Impact:** High memory (Vercel 1GB limit), slow response (2-3s), OOM risk.  
**Fix:** Push aggregations to SQL (`GROUP BY date, eventType`), use streaming/cursor for large datasets.  
**Status:** ⬜ Open  
**Load Test:** `load-test/scenarios/05-admin-analytics.js`

### H-04: Dashboard Admin — 25 Non-Aggregated KPI Queries
**File:** `app/api/admin/dashboard/route.ts:278-366`  
**Problem:** 25 parallel `countWhere` calls for KPIs that could be 4-5 `GROUP BY` queries.  
**Impact:** Added latency, Neon load, connection churn.  
**Fix:** Replace with aggregated queries: `GROUP BY role`, `GROUP BY status`, etc.  
**Status:** ⬜ Open  
**Load Test:** `load-test/scenarios/04-admin-dashboard.js`

### H-05: Reservation/Create — ensureUniqueCode Loop with SELECT
**File:** `app/api/reservation/create/route.ts:45-59`  
**Problem:** `while (attempts < 20)` loop with `SELECT` per iteration to check code uniqueness.  
**Impact:** Variable latency (1-20 round trips), contention under load.  
**Fix:** Use database-side unique constraint + `ON CONFLICT` retry, or UUID-based codes.  
**Status:** ⬜ Open  
**Load Test:** `load-test/scenarios/06-reservation-create.js`

### H-06: Vendor Reservations — depotAmount Calculated in JS per Row
**File:** `lib/vendor-dashboard.ts:591-668`, `app/api/reservation/vendor/route.ts:144-158`  
**Problem:** `calculateDepotTotal()` called in JavaScript for each reservation row; unnecessary join to `disponibilite`.  
**Impact:** Linear CPU cost, N+1 pattern risk.  
**Fix:** Add `depotAmount` column or computed column, calculate on insert.  
**Status:** ⬜ Open

---

## Medium (Maintainability)

### M-01: ESLint Errors (12 errors, 13 warnings)
**Source:** `lint-output.txt`  
**Errors:**
- `react-hooks/rules-of-hooks` — 1 (conditional hook)
- `react-hooks/set-state-in-effect` — 7 (see H-02)
- `react-hooks/exhaustive-deps` — 3 (missing deps)
- `@typescript-eslint/no-explicit-any` — 3 (pwa-install-prompt)
- `@typescript-eslint/no-require-imports` — 1 (find-popover.js)  
**Warnings:** Unused imports/vars (13)  
**Fix:** Address all errors; prefix unused with `_` or remove.  
**Status:** ⬜ Open

### M-02: Missing Database Indexes
**From:** Performance audit + query patterns  
**Needed:**
```sql
-- Search brand/format filtering
CREATE INDEX ON disponibilite (brand, format) WHERE status = 'disponible';

-- Notifications queries
CREATE INDEX ON notification (userId, read, archived, createdAt DESC);

-- Traffic events analytics
CREATE INDEX ON trafficEvent (createdAt, eventType);
```  
**Status:** ⬜ Open

### M-03: Cache Key Fragmentation — Search Includes page/pageSize
**File:** `app/api/recherche/route.ts:336`  
**Problem:** `cacheKeys.search()` includes `page` and `pageSize` in key → each page has separate cache entry.  
**Impact:** Low cache hit rate, redundant Neon queries.  
**Fix:** Cache full result set (or first N pages), paginate in memory.  
**Status:** ⬜ Open

### M-04: Notifications GET — 4 Serial Queries
**File:** `app/api/notifications/route.ts:140-195`  
**Problem:** 1 total count + 1 list + 3 separate count queries (unread, active, archived).  
**Impact:** 4× Neon round trips.  
**Fix:** Single query with conditional aggregation or `jsonb_build_object`.  
**Status:** ⬜ Open

### M-05: Analytics loadFirstSeen — N+1 Pattern (chunked IN)
**File:** `lib/analytics/queries.ts:88-114`  
**Problem:** `loadFirstSeen` chunks sessionIds by 800, runs separate query per chunk.  
**Impact:** Dozens of queries per analytics request.  
**Fix:** Single query with `WHERE sessionId IN (...)` or materialized view.  
**Status:** ⬜ Open

### M-06: Duplicated depotAmount Calculation
**Files:** `lib/reservation-amount.ts`, `app/api/reservation/create/route.ts`, `app/api/reservation/vendor/route.ts`  
**Problem:** Same calculation logic in 3 places.  
**Impact:** Inconsistency risk, maintenance burden.  
**Fix:** Single source of truth — database computed column or shared SQL function.  
**Status:** ⬜ Open

### M-07: In-Memory Server Cache Lost on Cold Start
**File:** `lib/server-cache.ts` (class `ServerCache` with `Map`)  
**Problem:** Cache lives in function instance memory; Vercel cold starts = empty cache.  
**Impact:** Near-zero hit rate in production serverless.  
**Fix:** Migrate to Vercel KV / Upstash Redis for cross-invocation persistence.  
**Status:** ⬜ Open

---

## Low (Polish)

### L-01: No Code Splitting on Dashboard Pages
**Files:** `app/dashboard/**/page.tsx`  
**Problem:** All dashboard code in main bundle.  
**Fix:** `React.lazy` + `Suspense` for tabs/sections.  
**Status:** ⬜ Open

### L-02: Prefetch Disabled Only for Vendor Role
**File:** `app/_components/dashboard/dashboard-shell.tsx:104`  
**Problem:** `linkPrefetch = role === 'vendor' ? false : undefined` — arbitrary.  
**Fix:** Use `IntersectionObserver` or hover-based prefetch for all roles.  
**Status:** ⬜ Open

### L-03: Search Debounce Not Centralized
**Files:** Search components throughout  
**Problem:** Each component implements own debounce or none.  
**Fix:** Shared `useDebouncedSearch` hook in `lib/`.  
**Status:** ⬜ Open

### L-04: sonner Toast Import in NotificationCenter
**File:** `app/_components/notifications/notification-center.tsx:40`  
**Problem:** Adds bundle weight to notifications page.  
**Fix:** Dynamic import or move to shared toast provider.  
**Status:** ⬜ Open

---

## Fixed / Verified

| ID | Issue | Fixed In | Verified |
|----|-------|----------|----------|
| F-01 | Notification search input spacing (`pl-10` → `pl-12`) | `app/_components/notifications/notification-center.tsx:664` | ✅ |
| F-02 | Build succeeds (with ignoreBuildErrors) | `next.config.ts` | ✅ |
| F-03 | Test suite runs (`pnpm test`) | `__tests__/` | ✅ |

---

## Tracking

- **Critical:** 4 open
- **High:** 6 open  
- **Medium:** 7 open
- **Low:** 4 open
- **Fixed:** 3

**Next Review:** After Phase 1 corrections complete.