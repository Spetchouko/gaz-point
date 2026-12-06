# Shared Libraries — `lib/`

## Purpose

Reusable utilities, services, configurations, and business logic shared across Server Components, Client Components, and API Routes.

## Structure

```
lib/
├── auth.ts                 # Better Auth configuration
├── auth-client.ts          # Client-side auth helpers
├── auth-session.ts         # Session helpers (getCurrentUser, requireModuleApi)
├── auth-routing.ts         # Role-based redirects
├── auth-secret.ts          # Secret resolution
├── db.ts                   # Database connection (re-export)
├── server-cache.ts         # In-memory cache + keys + invalidation
├── transient-retry.ts      # Retry wrapper for Neon transient errors
├── env.ts                  # Environment variable access
├── utils.ts                # cn(), formatting, helpers
├── errors.ts               # Error classes, errorMessage()
├── notifications.ts        # createNotification, buildNotificationLink
├── reservation-amount.ts   # Depot amount calculations
├── reservation-code.ts     # Reservation code generation
├── gaz.ts                  # Availability status logic
├── gas-brands.ts           # Brand matching/normalization
├── publicite.ts            # Ads fetching (unstable_cache)
├── publicite-config.ts     # Ads constants, validation
├── publicite-attribution.ts# Ads conversion tracking
├── analytics/              # Analytics aggregation
│   ├── queries.ts          # DB queries for traffic events
│   ├── aggregate.ts        # JS aggregation functions
│   ├── stats.ts            # Stats range resolution
│   └── seo-audit.ts        # SEO checks
├── vendor-dashboard.ts     # Vendor data fetching (cached, parallel)
├── vendor-access.ts        # Vendor subscription/promo checks
├── vendor-subscription.ts  # Subscription logic
├── vendor-depot-compat.ts  # Depot compatibility layer
├── client-dashboard.ts     # Client dashboard helpers
├── client-request.ts       # Client-side fetch wrapper
├── search-service.ts       # Search API client (class)
├── use-notification-unread-count.ts # Badge polling hook
├── use-debounced-value.ts  # Debounce hook
├── use-vendor-access.ts    # Vendor access hook
└── ... (many feature-specific files)
```

## Conventions

### Server vs Client

| File | Context | Notes |
|------|---------|-------|
| `auth.ts`, `db.ts`, `server-cache.ts` | **Server only** | Never import in client components |
| `auth-client.ts`, `use-*.ts` | **Client only** | `use client` at top |
| `utils.ts`, `env.ts`, `errors.ts` | **Universal** | Safe anywhere |
| `search-service.ts` | **Client** | Class with `fetch` |
| `vendor-dashboard.ts` | **Server** | Called from Server Components |
| `analytics/*.ts` | **Server** | Heavy aggregation |

**Rule:** If a file uses `db`, `auth`, `serverCache`, or Node APIs → **Server only**. Mark with comment `// Server only` if not obvious.

### Naming

- **Files:** `kebab-case.ts` — `server-cache.ts`
- **Exports:** `camelCase` for functions, `PascalCase` for classes/types
- **Constants:** `UPPER_SNAKE_CASE` — `MAX_STATS_EVENTS`
- **Types:** `PascalCase` + suffix — `SearchCriteria`, `VendorOverviewData`

### Error Handling

```typescript
// Custom errors for client-server communication
export class ClientRequestError extends Error {
  readonly kind: 'network' | 'aborted' | 'timeout' | 'server' | 'auth'
  readonly status?: number
  constructor(kind: Kind, message: string, status?: number)
}

// Server-side: always log with context
try {
  await db.insert(...)
} catch (err) {
  console.error('[lib/notifications] createNotification failed:', errorMessage(err))
  throw err // Re-throw for caller to handle
}

// errorMessage() helper for consistent logging
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
```

### Caching (`server-cache.ts`)

```typescript
// Keys
cacheKeys.search(criteria)           // Search results
cacheKeys.vendorOverview(vendorId)   // Vendor dashboard
cacheKeys.adminDashboard(period)     // Admin dashboard
cacheKeys.notificationsUnread(userId) // Badge count

// Tags for invalidation
cacheTags.availabilities
cacheTags.reservations
cacheTags.vendors
cacheTags.notifications

// Invalidation helpers
invalidateOnReservationChange(userId, vendorId?)
invalidateOnAvailabilityChange(vendorId)
invalidateOnPointChange(vendorId)
```

**Current Limitation:** In-memory `Map` — lost on cold start. **Migration target:** Vercel KV / Upstash Redis.

### Retry Logic (`transient-retry.ts`)

```typescript
// Wrap Neon queries that may fail transiently
await withTransientRetry(() => db.select(...).from(...), {
  attempts: 3,
  delayMs: 100,
  shouldRetry: (err) => isTransientError(err)
})
```

**Transient Errors:** Connection reset, timeout, temporary unavailability (Neon-specific).

### TypeScript

- **Strict mode:** Target (currently masked by `ignoreBuildErrors: true`)
- **No `any`:** Use `unknown`, generics, or proper types
- **Zod schemas** for all external input (API bodies, query params, webhooks)
- **Drizzle inferred types** for DB results: `typeof table.$inferSelect`

### Testing

- **Unit:** Pure functions in `__tests__/` (tsx files)
- **Integration:** Test via API routes or lib functions with test DB
- **Mocking:** Minimal — prefer real DB for integration tests

## Key Libraries

### `auth.ts` — Better Auth Config

**Server only.** Configures:
- Email/password + email OTP + Google OAuth
- Custom fields: `role`, `phoneNumber`, `approvalStatus`, `mustChangePassword`
- Hooks: `before create` (role normalization), `after create` (traffic, attribution, admin notification)
- Session `create.before` (active check, email verified check, role validation)
- Plugins: `emailOTP`, `phoneNumber`, `nextCookies`

### `auth-session.ts` — Session Helpers

**Server only.** Exports:
- `getCurrentUser()` — throws if no session, returns `{ user, session }`
- `requireModuleApi(module)` — admin/collab guard, checks permissions
- `getProUser()` — vendor guard + `hasVendorAccess` check

### `server-cache.ts` — In-Memory Cache

**Server only.** `ServerCache` class with:
- `get<T>(key)`, `set<T>(key, data, { ttlMs, tags })`
- `invalidateByTag(tag)`, `invalidate(key)`, `clear()`
- `cacheKeys` object for consistent key generation
- `cacheTags` object for grouped invalidation
- `getCachedOrFetch(key, fetcher, options)` helper

### `vendor-dashboard.ts` — Vendor Data Layer

**Server only.** Main entry for vendor dashboard data.
- `getVendorOverview(vendorId)` — cached 60s, parallel `Promise.allSettled`
- `getVendorAvailabilitiesPage(vendorId, page, pageSize)` — paginated
- `getVendorReservations(vendorId, limit, offset)` — with depotAmount calc
- `getVendorProfile(vendorId)`, `getVendorPointIds(vendorId)`
- `reservationBelongsToVendor(reservationId, vendorId)` — ownership check

**Pattern:** `Promise.allSettled` for isolation — one failure doesn't block others.

### `analytics/queries.ts` — Traffic Event Queries

**Server only.** Fetches `trafficEvent` for analytics.
- `loadRangeEvents(range)` → current + previous periods (LIMIT 50,001)
- `loadFirstSeen(sessionIds)` → chunked IN queries (800 per chunk)
- `countActiveVisitors(now)` → distinct sessions in last 5 min

**Known Issue:** 50k rows in RAM, JS aggregation — see `KNOWN-ISSUES.md` H-01, M-05.

### `search-service.ts` — Search API Client

**Client only.** `SearchService` class:
- `normalizeCriteria()`, `buildSearchUrl()`, `buildPublicSearchUrl()`
- `search(criteria, options)` — authenticated search
- `searchPublic(criteria, options)` — public search
- `buildResultsUrl()`, `buildPublicResultsUrl()`, `buildEditSearchUrl()`
- Normalizes response to `SearchResponse` type

### `notifications.ts` — Notification Helpers

**Server only.**
- `createNotification({ userId, type, title, message, link })`
- `buildNotificationLink(type, entityId, context)` — generates dashboard URLs

### `reservation-amount.ts` — Price Calculations

**Universal.** Pure functions:
- `calculateReservationAmount()` — platform fee (500 FCFA)
- `calculateDepotTotal({ serviceType, gasPrice, quantity, fees... })` — total at depot
- `ReservationServiceType` — 'recharge' | 'exchange' | 'gasSale'

**Duplicated** in 3 places — see `KNOWN-ISSUES.md` M-06.

### `gaz.ts` — Availability Logic

**Universal.**
- `effectiveStatus(status, updatedAt)` — computes real status from stored + time
- `isStale(createdAt)` — > 24h old
- `AvailabilityStatus` — 'disponible' | 'a_confirmer' | 'indisponible'

### `gas-brands.ts` — Brand Matching

**Universal.**
- `gasBrandMatches(stored, requested)` — fuzzy match (case-insensitive, aliases)
- `normalizeBrandName(name)` — canonical form

## Prohibited

- ❌ `import { db } from '@/db'` in client files
- ❌ `import { serverCache }` in client files
- ❌ `any` types (use `unknown` or generics)
- ❌ Side effects at module level (DB connections, timers)
- ❌ Circular dependencies (check with `pnpm dlx madge --circular`)
- ❌ Duplicated business logic (single source of truth)
- ❌ Magic numbers (use constants with clear names)