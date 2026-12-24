# Architecture Documentation — GazPoints

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENT (Browser)                         │
│  Next.js 16 App Router — React 19 — Tailwind v4 — shadcn/ui    │
└─────────────────────────────┬───────────────────────────────────┘
                              │ HTTPS
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                     VERCEL EDGE NETWORK                         │
│  • Static assets (CDN)                                          │
│  • Edge Middleware (auth redirect, i18n)                       │
│  • Serverless Functions (API routes, SSR)                      │
└─────────────────────────────┬───────────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│   NEON POSTGRES │ │   VERCEL KV     │ │  EXTERNAL APIs  │
│  (Serverless)   │ │  (Redis/Upstash)│ │  (Email, SMS,   │
│  • HTTP Driver  │ │  • Session cache│ │   Payments)     │
│  • Pooling      │ │  • Rate limits  │ │  • Nodemailer   │
│  • Branching    │ │  • Cache API    │ │  • GeniusPay    │
└─────────────────┘ └─────────────────┘ └─────────────────┘
```

## Technology Stack

| Layer | Technology | Version | Purpose |
|-------|------------|---------|---------|
| Framework | Next.js | 16.3.7 | App Router, Server Components, Server Actions |
| Runtime | React | 19.2.8 | UI library |
| Language | TypeScript | 5.x | Type safety |
| Styling | Tailwind CSS | 4.x | Utility-first CSS |
| UI Components | shadcn/ui | Latest | Accessible component primitives |
| Database ORM | Drizzle ORM | 1.0.0-rc.4 | Type-safe SQL |
| Database | Neon PostgreSQL | Serverless | Managed Postgres |
| Auth | Better Auth | 1.7.7 | Email/password, OTP, OAuth |
| Email | Nodemailer | 10.x | SMTP (Gmail) |
| Payments | GeniusPay | Custom | Mobile money (Wave, Orange, MTN) |
| Charts | Recharts | 3.10.1 | Dashboard visualizations |
| Validation | Zod | 4.6.7 | Schema validation |
| Testing | tsx + custom | — | Unit/integration tests |
| Load Testing | k6 | 0.53 | Performance validation |
| Deployment | Vercel | — | Serverless hosting |

## Data Flow Patterns

### 1. Server Component → Database (Direct)
```
Page (Server Component)
    │
    ├─► lib/vendor-dashboard.ts → getVendorOverview()
    │       │
    │       └─► db (Drizzle) → Neon HTTP → PostgreSQL
    │
    └─► Render with data
```
**Used for:** Dashboard overviews, lists, admin pages  
**Benefits:** No API round trip, streaming SSR, SEO-friendly

### 2. Client Component → API Route → Database
```
Client Component (use client)
    │
    ├─► fetch('/api/recherche?...')
    │       │
    │       └─► API Route (app/api/recherche/route.ts)
    │             │
    │             └─► db (Drizzle) → Neon HTTP → PostgreSQL
    │
    └─► setState / render
```
**Used for:** Search, forms, interactive features  
**Benefits:** Client-side interactivity, optimistic updates

### 3. Server Action → Database (Mutation)
```
<form action={createReservationAction}>
    │
    └─► Server Action (lib/actions.ts)
          │
          └─► db (Drizzle) → Neon HTTP → PostgreSQL
```
**Used for:** Mutations (create, update, delete)  
**Benefits:** Progressive enhancement, no API route needed

### 4. Background/Cron → Database
```
Vercel Cron / Inngest / Manual
    │
    ├─► lib/analytics/queries.ts → loadRangeEvents()
    │       │
    │       └─► db → Neon → Aggregations
    │
    └─► Store results / trigger notifications
```
**Used for:** Analytics aggregation, cleanup, notifications

## Database Schema (Key Tables)

```
user ◄──────────────────────────────────────────────┐
  │                                                │
  ├── session (auth)                               │
  ├── account (OAuth)                              │
  ├── verification (OTP)                           │
  ├── pointDeVente (vendor owns) ◄─────────────────┤
  │       │                                        │
  │       ├── disponibilite (vendor reports)       │
  │       ├── reservation (client books)           │
  │       ├── pointDeVenteBouteille (inventory)    │
  │       └── recharge (client purchases)          │
  │                                                │
  ├── vendorSubscription (billing)                 │
  ├── vendorPromoAccess (admin granted)            │
  ├── paymentTransaction (webhooks)                │
  ├── notification (user alerts)                   │
  ├── avis (reviews)                               │
  ├── adminAction (audit log)                      │
  ├── collaborateurPermission (RBAC)               │
  └── trafficEvent (analytics)                     │
```

**Key Relationships:**
- `user 1:N pointDeVente` (vendor owns points)
- `pointDeVente 1:N disponibilite` (vendor reports availability)
- `user 1:N reservation` (client books)
- `reservation N:1 pointDeVente` (at a specific point)
- `reservation N:1 disponibilite` (from specific availability)

## API Architecture

### Route Groups

| Prefix | Auth | Purpose | Guard |
|--------|------|---------|-------|
| `/api/auth/*` | None | Better Auth endpoints | — |
| `/api/admin/*` | Admin/Collab | Admin management | `requireModuleApi` |
| `/api/vendor/*` | Vendor | Vendor operations | `hasVendorAccess` |
| `/api/reservation/*` | Client/Vendor | Booking flow | `getCurrentUser` |
| `/api/notifications/*` | Authenticated | Notifications | `auth.api.getSession` |
| `/api/recherche*` | Optional | Search | `getCurrentUser` (auth) / none (public) |

### Request/Response Standards

```typescript
// Success
{ ok: true, data: T, meta?: { pagination, cached } }

// Error (4xx)
{ error: string, details?: ZodError[] }

// Error (5xx)
{ error: string } // Logged server-side with full context
```

### Caching Strategy

| Data Type | Cache | TTL | Invalidation |
|-----------|-------|-----|--------------|
| Publicités (slots) | `unstable_cache` (Next.js) | 5 min | `revalidateTag('publicite:slots')` |
| Search results | `serverCache` (in-memory) | 5-30s | Tag-based on mutation |
| Vendor overview | `serverCache` | 60s | Tag-based on mutation |
| Admin dashboard | `serverCache` | 60s | Tag-based on mutation |
| Notifications | None (real-time needed) | — | — |

**Cache Keys:** `lib/server-cache.ts` → `cacheKeys.*`  
**Cache Tags:** `lib/server-cache.ts` → `cacheTags.*`  
**Invalidation:** `lib/server-cache.ts` → `invalidateOn*Change()`

## Authentication Flow

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Client    │────►│  Better Auth │────►│   Neon DB   │
│  (Browser)  │     │   (Server)   │     │  (Users)    │
└─────────────┘     └─────────────┘     └─────────────┘
       │                   │
       │ 1. POST /api/auth/sign-in/email
       │    { email, password }
       │
       ▼                   ▼
┌─────────────┐     ┌─────────────┐
│  Session    │◄────│  Set-Cookie │
│  Cookie     │     │  (httpOnly, │
│  (JWT)      │     │   Secure)   │
└─────────────┘     └─────────────┘
       │
       ▼ Subsequent requests include cookie
┌─────────────┐
│  Middleware │ (middleware.ts)
│  Validates  │
│  Session    │
└─────────────┘
       │
       ▼
┌─────────────┐     ┌─────────────┐
│  Protected  │────►│  Page/API   │
│  Route      │     │  Handler    │
└─────────────┘     └─────────────┘
```

**Role Guards:**
- `getCurrentUser()` — throws if no session
- `requireModuleApi(module)` — admin/collab, checks `collaborateurPermission`
- `hasVendorAccess(userId)` — subscription active OR promo active

## Vendor Access Control

```
┌────────────────────────────────────────────────────────────┐
│                    VENDOR DASHBOARD ACCESS                  │
└────────────────────────────────────────────────────────────┘
                              │
                              ▼
                    ┌─────────────────┐
                    │ hasVendorAccess │
                    │   (userId)      │
                    └────────┬────────┘
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
    ┌─────────────────────┐       ┌─────────────────────┐
    │ vendorSubscription  │       │ vendorPromoAccess   │
    │ status = 'active'   │       │ status = 'active'   │
    │ currentPeriodEnd >  │       │ periodEnd > now     │
    │ now                 │       │                     │
    └─────────────────────┘       └─────────────────────┘
              │                             │
              └──────────────┬──────────────┘
                             ▼
                    ┌─────────────────┐
                    │   GRANT ACCESS  │
                    │  (if either     │
                    │   active)       │
                    └─────────────────┘
```

**Files:** `lib/vendor-access.ts`, `lib/vendor-subscription.ts`, `lib/vendor-dashboard.ts`

## Search Architecture

```
┌────────────────────────────────────────────────────────────┐
│                      SEARCH FLOW                            │
└────────────────────────────────────────────────────────────┘

Client (SearchService)
    │
    ├─► buildSearchUrl(criteria, page, pageSize)
    │       │
    │       ▼
    │   GET /api/recherche?brand=...&format=...&page=1&pageSize=20
    │       │
    │       ▼
    │   API Route (app/api/recherche/route.ts)
    │       │
    │       ├─► getCurrentUser() → auth check
    │       │
    │       ├─► cacheKeys.search({ scope: 'auth', ... })
    │       │       │
    │       │       └─► serverCache.get(key) → HIT? return cached
    │       │
    │       └─► fetchPointsWithFallback()
    │             │
    │             ├─► SELECT * FROM point_de_vente WHERE is_active [+ zone]
    │             │       │
    │             │       └─► PROBLEM: No LIMIT, returns ALL points
    │             │
    │             ├─► pointIds = allPoints.map(p => p.id)
    │             │
    │             ├─► SELECT * FROM disponibilite
    │             │     WHERE pointId IN (pointIds...) [+ brand, format]
    │             │       │
    │             │       └─► PROBLEM: IN clause with thousands of IDs
    │             │
    │             ├─► JavaScript loop: filter, map, transform
    │             │       │
    │             │       └─► PROBLEM: brand filtering duplicated in JS
    │             │
    │             └─► Fallback logic for broad search / no results
    │
    └─► SearchResponse { results, pagination, disponibiliteIds }
```

**Optimization Targets (from audit):**
1. Add `LIMIT` to points query
2. Push brand/format filters to SQL
3. Single aggregated query instead of 2+JS loop
4. Cache full result set, paginate in memory

## Reservation Flow

```
┌────────────────────────────────────────────────────────────┐
│                    RESERVATION FLOW                         │
└────────────────────────────────────────────────────────────┘

Client
    │
    ├─► POST /api/reservation/create
    │     { disponibiliteId, quantity, serviceType }
    │
    ▼
API Route (app/api/reservation/create/route.ts)
    │
    ├─► getCurrentUser() → auth
    │
    ├─► Validate disponibilite exists, not expired, has stock
    │
    ├─► Calculate depotAmount (gasPrice + fees × quantity)
    │
    ├─► ATOMIC STOCK RESERVATION:
    │     UPDATE disponibilite
    │     SET reservedQuantity = reservedQuantity + quantity
    │     WHERE id = $1
    │       AND (quantity IS NULL OR quantity - reservedQuantity >= $2)
    │     RETURNING id
    │     │
    │     └─► If 0 rows → 409 "Stock insuffisant"
    │
    ├─► INSERT reservation (confirmed, expiresAt = +24h)
    │
    ├─► Create notifications (client + vendor)
    │
    ├─► Invalidate caches (reservations, availabilities)
    │
    └─► Return { reservation: { code, depotAmount, expiresAt } }
```

**Key Design:** Conditional UPDATE for atomic stock reservation without transactions (Neon HTTP driver doesn't support `db.transaction()`).

## Analytics Pipeline

```
┌────────────────────────────────────────────────────────────┐
│                    ANALYTICS PIPELINE                       │
└────────────────────────────────────────────────────────────┘

Client (page views, clicks, searches)
    │
    ├─► POST /api/traffic (batched via beacon/fetch)
    │
    ▼
API Route → INSERT INTO trafficEvent
    │
    ▼
Admin requests /api/admin/statistiques/overview
    │
    ├─► loadRangeEvents(range) → 2 queries (current + previous)
    │       │
    │       └─► LIMIT 50,001 each → PROBLEM: 50k rows in RAM
    │
    ├─► loadFirstSeen(sessionIds) → chunked IN queries
    │       │
    │       └─► PROBLEM: N+1 pattern
    │
    ├─► JavaScript aggregation:
    │     buildTrafficSeries, buildNewReturningSeries,
    │     buildSourceBreakdown, buildHourlyFrequency, ...
    │
    └─► Response with totals, charts, breakdowns
```

**Optimization Targets:**
1. Push aggregations to SQL (`GROUP BY date, eventType`)
2. Materialized views for common periods
3. Streaming cursor for large datasets

## Deployment Architecture

```
┌────────────────────────────────────────────────────────────┐
│                      DEPLOYMENT                             │
└────────────────────────────────────────────────────────────┘

Git Push (main)
    │
    ▼
Vercel Build
    │
    ├─► pnpm install
    │
    ├─► pnpm build
    │     │
    │     ├─► next build (Turbopack)
    │     │     │
    │     │     └─► TypeScript check SKIPPED (ignoreBuildErrors)
    │     │
    │     └─► Static generation (124 pages)
    │
    ├─► Deploy to Vercel Edge Network
    │     │
    │     ├─► Static assets → CDN
    │     ├─► Serverless Functions → API routes, SSR
    │     └─► Edge Middleware → Auth, i18n
    │
    └─► Post-deploy
          │
          ├─► Neon: No migration (manual via `pnpm db:push`)
          ├─► Vercel KV: Cache warm (optional)
          └─► Health check: /api/auth/health
```

**Environment Variables (Vercel):**
- `DATABASE_URL` — Neon connection string
- `BETTER_AUTH_SECRET` — Auth encryption key
- `BETTER_AUTH_URL` — Production URL
- `NEXT_PUBLIC_SITE_URL` — Public URL
- `GOOGLE_CLIENT_ID/SECRET` — OAuth
- `EMAIL_SERVER_*` — Nodemailer SMTP
- `GENIUSPAY_*` — Payment credentials

## Security Considerations

| Layer | Measures |
|-------|----------|
| **Auth** | httpOnly Secure cookies, JWT rotation, email verification required, rate-limited OTP |
| **API** | Zod validation on all inputs, role guards, ownership checks |
| **Database** | Parameterized queries (Drizzle), no raw SQL, RLS not used (app-level) |
| **Payments** | Webhook signature verification, idempotency keys, sandbox/prod separation |
| **Headers** | CSP, HSTS, X-Frame-Options via Next.js config |
| **Dependencies** | `pnpm audit` in CI, pinned versions |

## Scaling Strategy

| Component | Current | Scale Trigger | Action |
|-----------|---------|---------------|--------|
| Neon Compute | Auto (serverless) | CPU > 70% | Auto-scales |
| Neon Storage | ~2-5 GB (base64 images) | > 10 GB | Migrate images to Blob |
| Vercel Functions | On-demand | Timeout rate > 1% | Optimize queries |
| Vercel KV | Not used | Cache hit < 50% | Migrate from in-memory |
| Bandwidth | Vercel included | > 1 TB/mo | Optimize images, enable compression |

## Development Environment

```bash
# Local requires:
# - Node.js 20+
# - pnpm 9+
# - WSL2 (Windows) or native Linux/macOS
# - .env.local with DATABASE_URL (local Neon branch or Docker Postgres)

# Commands:
pnpm dev          # Turbopack dev server (port 3000)
pnpm db:studio    # Drizzle Studio (port 4983)
pnpm test         # Unit/integration tests
```

## Migration Strategy (Neon)

1. **Schema changes** → `db/schema.ts` → `pnpm db:generate` → `db/migrations/XXXX.sql`
2. **Review SQL** → Never edit generated migration
3. **Apply** → `pnpm db:push` (dev) or `psql` (prod)
4. **Branching** → Neon branch per PR for preview deployments
5. **Rollback** → `pg_dump` + restore or Neon instant restore

---

*This document reflects the architecture as of 2026-12-05. Update on significant changes via `/sync`.*