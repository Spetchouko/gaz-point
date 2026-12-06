# API Routes — `app/api/`

## Purpose

Server-only endpoints for data mutations, searches, auth, and integrations. Run on Vercel Serverless Functions.

## Conventions

### Route Structure

```
app/api/
├── auth/                 # Better Auth endpoints (auto-generated)
├── admin/                # Admin management (requireModuleApi)
│   ├── dashboard/        # Admin overview stats
│   ├── statistiques/     # Analytics
│   ├── users/            # User management
│   ├── vendors/          # Vendor approval/promo
│   ├── publicite/        # Ads management
│   └── ...
├── vendor/               # Vendor operations (hasVendorAccess)
├── reservation/          # Booking flow (authenticated)
├── notification/         # Notifications (authenticated)
├── recherche/            # Search (auth + public)
├── disponibilite/        # Availability CRUD
├── depot/                # Point de vente CRUD
├── avis/                 # Reviews
├── payment/              # Payment webhooks/initiation
├── user/                 # Profile, preferences, avatar
└── traffic/              # Analytics ingestion
```

### HTTP Methods

| Method | Purpose | Example |
|--------|---------|---------|
| `GET` | Read (list, detail, search) | `GET /api/recherche?brand=Total` |
| `POST` | Create, complex actions | `POST /api/reservation/create` |
| `PATCH` | Partial update | `PATCH /api/notifications` (mark read) |
| `DELETE` | Delete | `DELETE /api/notifications/[id]` |

### Request Handling

```typescript
export async function GET(request: NextRequest) {
  // 1. Auth guard
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user) {
    return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
  }

  // 2. Role/permission guard (if needed)
  const staff = await requireModuleApi('statistiques')
  if (!staff) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
  }

  // 3. Parse & validate query params
  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10))
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') ?? '20', 10)))

  // 4. Build cache key
  const cacheKey = cacheKeys.search({ ... })
  const cached = serverCache.get(cacheKey)
  if (cached) return NextResponse.json({ ...cached, cached: true })

  // 5. Execute query (with retry)
  try {
    const data = await withTransientRetry(() => db.select(...).from(...))
    
    // 6. Build response
    const response = { results: data, pagination: {...} }
    
    // 7. Cache & return
    serverCache.set(cacheKey, response, { ttlMs: 30_000, tags: ['search'] })
    return NextResponse.json(response)
  } catch (err) {
    console.error('[GET /api/...] error:', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
```

### Response Format

```typescript
// Success (list)
{ results: T[], count: number, totalCount: number, page: number, pageSize: number, totalPages: number, ... }

// Success (single)
{ ok: true, data: T }

// Success (mutation)
{ ok: true, message: string, id?: string }

// Error (4xx)
{ error: string, details?: ZodError[] }

// Error (5xx)
{ error: string } // Details logged server-side only
```

### Validation

- **Query params:** Manual parsing + `Math.max`/`Math.min` bounds
- **Body:** `await request.json()` + Zod schema
- **Never trust client input** — validate server-side

```typescript
const body = await request.json().catch(() => null)
if (!body) return NextResponse.json({ error: 'Corps invalide' }, { status: 400 })

const result = schema.safeParse(body)
if (!result.success) {
  return NextResponse.json({ error: 'Données invalides', details: result.error.format() }, { status: 400 })
}
```

### Error Handling

- **Always** `console.error` with context prefix: `[METHOD /api/route]`
- **Never** expose stack traces or DB errors to client
- **Return** appropriate status: 400 (validation), 401 (auth), 403 (forbidden), 404 (not found), 409 (conflict), 500 (server)
- **Wrap** DB calls in `withTransientRetry` for Neon transient errors

### Caching

```typescript
import { serverCache, cacheKeys, cacheTags } from '@/lib/server-cache'

// Read
const cached = serverCache.get(cacheKey)
if (cached) return NextResponse.json({ ...cached, cached: true })

// Write
serverCache.set(cacheKey, data, { ttlMs: 30_000, tags: ['search', 'availabilities'] })

// Invalidate (after mutation)
serverCache.invalidateByTag(cacheTags.availabilities)
```

**Cache TTL Guidelines:**
- Search/availability: 5-30s (freshness critical)
- Admin dashboard: 60s
- Vendor overview: 60s
- Publicités: 5min (`unstable_cache` with `revalidateTag`)

### Database Queries

- **Explicit selects:** `.select({ id: table.id, name: table.name })` — never `SELECT *`
- **Pagination:** `.limit(pageSize).offset((page-1)*pageSize)`
- **Parallel:** `await Promise.all([query1, query2, query3])`
- **Joins:** `.innerJoin()` / `.leftJoin()` with explicit select
- **Aggregations:** `count()`, `sql\`count(*) filter (...)\``

### Auth Guards

| Guard | Import | Use For |
|-------|--------|---------|
| `getCurrentUser()` | `@/lib/session` | Client/vendor APIs |
| `requireModuleApi(module)` | `@/lib/session` | Admin/collaborateur APIs |
| `hasVendorAccess(userId)` | `@/lib/vendor-access` | Vendor dashboard APIs |
| `auth.api.getSession()` | `better-auth` | Custom auth logic |

### Rate Limiting

- **Auth endpoints:** Better Auth built-in (60s cooldown OTP)
- **Search:** Consider per-IP/IP+user limit (not yet implemented)
- **Mutations:** Consider per-user limit (not yet implemented)

### External Integrations

| Integration | Endpoint | Verification |
|-------------|----------|--------------|
| GeniusPay | `POST /api/payment/campay/webhook` | Signature + IP allowlist |
| Nodemailer | `lib/email.ts` | SMTP auth |
| Better Auth | `/api/auth/[...all]` | JWT in cookie |

### Testing

- **Unit:** `__tests__/` — test lib functions, not routes directly
- **Integration:** Test DB operations via lib functions
- **Load:** `load-test/scenarios/*.js` — k6 against staging
- **Manual:** Postman/curl against local/dev

### Prohibited

- ❌ `console.log` in production (use `console.error` for errors)
- ❌ `try/catch` that swallows errors and returns 200
- ❌ Direct `db` imports in components (use lib/ services)
- ❌ `SELECT *` or implicit selects
- ❌ Mutations in `GET` handlers
- ❌ Missing auth guards on protected routes
- ❌ Hardcoded status codes (use constants)
- ❌ `any` types in responses