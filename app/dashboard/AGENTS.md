# Dashboard Pages — `app/dashboard/`

## Purpose

Protected dashboard routes for four roles: client, vendor, admin, collaborateur. All require authentication.

## Structure

```
app/dashboard/
├── layout.tsx                 # Root layout (auth check, redirect)
├── page.tsx                   # Redirects to role-appropriate home
├── client/                    # Client dashboard (role: client)
│   ├── page.tsx               # Home → searches
│   ├── recherches/            # Search history
│   ├── reservations/          # My reservations
│   ├── notifications/         # Notification center
│   ├── profil/                # Profile settings
│   └── parametres/            # Preferences
├── vendor/                    # Vendor dashboard (role: vendor + access)
│   ├── page.tsx               # Home → overview
│   ├── depot/                 # Point de vente management
│   │   ├── page.tsx           # List/create
│   │   ├── disponibilites/    # Availability management
│   │   ├── reservations/      # Reservation management
│   │   └── services/          # Service config
│   ├── historique/            # Activity history
│   ├── notifications/         # Notification center
│   ├── profil/                # Profile
│   ├── parametres/            # Settings
│   ├── abonnement/            # Subscription management
│   └── resultats-recherche/   # Search results
├── admin/                     # Admin dashboard (role: admin, collaborateur)
│   ├── page.tsx               # Overview (stats, charts)
│   ├── analytics/             # Detailed analytics
│   ├── utilisateurs/          # User management
│   ├── vendeurs/              # Vendor approval/promo
│   ├── points-de-vente/       # Point management
│   ├── disponibilites/        # Availability oversight
│   ├── reservations/          # All reservations
│   ├── publicite/             # Ads management
│   ├── abonnements/           # Subscription oversight
│   ├── collaborateurs/        # Collaborateur management
│   ├── historique/            # Admin activity log
│   ├── notifications/         # Notification center
│   ├── parametres/            # Settings
│   └── resultats-recherche/   # Search results
└── collaborateur/             # Collaborateur dashboard (limited admin)
    ├── page.tsx
    ├── utilisateurs/
    ├── vendeurs/
    ├── disponibilites/
    ├── publicite/
    ├── statistiques/
    └── notifications/
```

## Conventions

### Authentication & Authorization

**Root layout (`layout.tsx`):**
- Calls `getCurrentUser()` — redirects to login if no session
- Determines role from `user.role`
- Redirects to role-appropriate home:
  - `client` → `/dashboard/client` (or `/dashboard/recherches`)
  - `vendor` → `/dashboard/vendeur` (if access) or `/dashboard/vendeur/abonnement`
  - `admin` → `/dashboard/admin`
  - `collaborateur` → `/dashboard/collaborateur`

**Page-level guards:**
- Client pages: `getCurrentUser()` (already checked in layout)
- Vendor pages: `hasVendorAccess(userId)` — checks subscription OR promo
- Admin pages: `requireModuleApi('moduleName')` — checks collaborateur permissions
- Collaborateur pages: `requireModuleApi('moduleName')`

### Layout Pattern

All dashboards use `DashboardShell` from `@/app/_components/dashboard/dashboard-shell`:

```tsx
import { DashboardShell } from '@/app/_components/dashboard/dashboard-shell'

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardShell
      role="vendor" // or 'client', 'admin', 'collaborateur'
      session={user}
      subscriptionStatus={subscriptionStatus}
      promoStatus={promoStatus}
      accessSource={accessSource}
    >
      {children}
    </DashboardShell>
  )
}
```

**DashboardShell Props by Role:**

| Role | Required Props |
|------|----------------|
| `client` | `role="client"`, `session` |
| `vendor` | `role="vendor"`, `session`, `subscriptionStatus`, `promoStatus`, `accessSource` |
| `admin` | `role="admin"`, `session`, `navGroups`, `permissions`, `headerActions` |
| `collaborateur` | `role="collaborateur"`, `session`, `navGroups`, `permissions` |

### Data Fetching

**Server Components (preferred):**
- Fetch directly in page/component using lib services
- `vendor-dashboard.ts` for vendor data
- `lib/analytics/queries.ts` for admin analytics
- Direct Drizzle queries for simple lookups

**Client Components:**
- Fetch via API routes (`/api/...`)
- Use `SearchService` for search
- `useNotificationUnreadCount` for badge

### Loading & Error States

```tsx
// Page-level loading.tsx (Next.js)
export default function Loading() {
  return <DashboardSkeleton />
}

// Error boundary (page-level error.tsx)
'use client'
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <DashboardShell role="vendor">
      <ErrorDisplay error={error} onRetry={reset} />
    </DashboardShell>
  )
}
```

### Vendor Access Control

**Critical:** Vendor dashboard requires active subscription OR promo access.

```typescript
// In vendor page/layout
const hasAccess = await hasVendorAccess(user.id)
if (!hasAccess) {
  redirect('/dashboard/vendeur/abonnement')
}
```

**Access Sources:**
- `subscriptionStatus === 'active'` — paid subscription
- `promoStatus === 'active'` — admin-granted promo access
- `accessSource` — 'subscription' | 'promo' | 'none' (for UI)

**Pages gated:**
- `/dashboard/vendeur/*` — all require access
- `/dashboard/vendeur/abonnement` — always accessible (manage subscription)

### Admin Collaborateur Permissions

**Module-based:** `collaborateurPermission` table links user to modules.

```typescript
// Modules: 'utilisateurs' | 'vendeurs' | 'disponibilites' | 'marketing' | 'statistiques'
const staff = await requireModuleApi('statistiques')
if (!staff) return NextResponse.json({ error: 'Non autorisé' }, { status: 403 })
```

**NavGroups:** Admin/collaborateur navigation built from `navGroups` prop with `requiredPermission`.

### Client Components in Dashboard

Mark with `use client`:
- Forms (search, filters, create/edit)
- Interactive tables (sort, paginate, select)
- Charts (Recharts)
- Modals, dialogs, drawers
- Notification center
- Any `useState`/`useEffect`/`useRouter`

### Styling

- **Container:** `<div className="container mx-auto px-4 py-6 sm:px-6 lg:px-8">`
- **Section headers:** `<h1 className="font-heading text-2xl font-extrabold">`
- **Cards:** `<Card><CardHeader>...</CardHeader><CardContent>...</CardContent></Card>`
- **Tables:** `<Table><TableHeader>...<TableBody>...`
- **Empty states:** `<Card className="text-center py-12"><Icon /><h3><p>`
- **Skeletons:** `SkeletonGrid` or custom `<div className="animate-pulse bg-muted">`

## Key Pages

### Client Dashboard

| Route | Purpose | Data Source |
|-------|---------|-------------|
| `/dashboard/client` | Redirect to searches | — |
| `/dashboard/recherches` | Search form + history | `SearchService` + `/api/recherche` |
| `/dashboard/reservations` | My reservations | `/api/reservation/my` |
| `/dashboard/notifications` | Notification center | `NotificationCenter` component |
| `/dashboard/profil` | Profile, avatar | `/api/user/me`, `/api/user/avatar` |
| `/dashboard/parametres` | Preferences, theme | `/api/user/preferences` |

### Vendor Dashboard

| Route | Purpose | Data Source |
|-------|---------|-------------|
| `/dashboard/vendeur` | Overview (stats, activity) | `getVendorOverview()` |
| `/dashboard/vendeur/depot` | Point management | `getVendorDepots()`, `getVendorPointIds()` |
| `/dashboard/vendeur/depot/disponibilites` | Availability CRUD | `getVendorAvailabilitiesPage()` |
| `/dashboard/vendeur/depot/reservations` | Reservation mgmt | `/api/reservation/vendor` |
| `/dashboard/vendeur/historique` | Activity log | `getVendorOverview().activities` |
| `/dashboard/vendeur/abonnement` | Subscription mgmt | `/api/vendor/subscription/*` |

### Admin Dashboard

| Route | Purpose | Data Source |
|-------|---------|-------------|
| `/dashboard/admin` | Overview (KPIs, charts) | `/api/admin/dashboard` |
| `/dashboard/admin/analytics` | Detailed analytics | `/api/admin/statistiques/overview` |
| `/dashboard/admin/utilisateurs` | User management | `/api/admin/users` |
| `/dashboard/admin/vendeurs` | Vendor approval | `/api/admin/vendors/*` |
| `/dashboard/admin/publicite` | Ads management | `/api/admin/publicite` |
| `/dashboard/admin/statistiques` | Analytics deep-dive | `/api/admin/statistiques/*` |

## Testing

- **Manual:** Desktop (1920px), Tablet (768px), Mobile (375px) — both themes
- **Auth states:** Unauthenticated, authenticated (each role), expired session
- **Vendor states:** No access, promo only, subscription only, both
- **Data states:** Empty, loading, error, partial, full
- **Load test:** `load-test/scenarios/04-admin-dashboard.js`, `05-admin-analytics.js`

## Prohibited

- ❌ Direct `db` imports in page components (use lib/ services)
- ❌ Missing auth guards
- ❌ Vendor pages without `hasVendorAccess` check
- ❌ Admin pages without `requireModuleApi`
- ❌ Client Components without `use client` when needed
- ❌ Inline styles (use Tailwind)
- ❌ `any` types
- ❌ Hardcoded role strings (use `UserRole` type)