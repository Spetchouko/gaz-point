# Shared Components — `app/_components/`

## Purpose

Reusable components used across multiple dashboards (client, vendor, admin, collaborateur). Can be Server or Client Components.

## Conventions

### Server vs Client

- **Default: Server Component** — no `use client` directive
- **Add `use client` only when needed:**
  - `useState`, `useEffect`, `useRef`, `useCallback`, `useMemo`
  - Browser APIs (`localStorage`, `window`, `document`)
  - Event handlers (`onClick`, `onChange`, `onSubmit`)
  - Third-party libs requiring client (charts, maps, editors)

### Component Structure

```
ComponentName.tsx
├── Imports (external → internal → types)
├── Type definitions (Props, internal types)
├── Component function
│   ├── Early returns (loading, error, empty)
│   ├── Main render
│   └── Helpers (nested functions)
└── Export
```

### Naming

- **Files:** `PascalCase.tsx` — `NotificationCenter.tsx`
- **Components:** `PascalCase` — `export function NotificationCenter()`
- **Props:** `ComponentNameProps` — `interface NotificationCenterProps`
- **Types:** Co-located in file or `types.ts` if shared

### Styling

- **Tailwind v4** — utility classes, `cn()` for conditionals
- **CSS Variables** — `--background`, `--foreground`, `--primary`, etc.
- **Dark Mode** — automatic via `ThemeProvider`, use `dark:` prefix
- **shadcn/ui** — import from `@/components/ui/*`, extend don't modify

### State Management

- **Local state:** `useState` / `useReducer`
- **Server state:** Fetch in Server Component, pass as props
- **Client cache:** SWR / React Query if needed (not yet used)
- **URL state:** Search params via `useSearchParams` (client) or `searchParams` prop (server)

### Common Patterns

#### Loading/Error/Empty States

```tsx
if (loading) return <Skeleton />
if (error) return <ErrorMessage message={error} onRetry={refetch} />
if (items.length === 0) return <EmptyState message="Aucune donnée" />
```

#### Conditional Rendering with `cn`

```tsx
<div className={cn(
  'base-classes',
  isActive && 'active-classes',
  variant === 'primary' && 'primary-classes'
)} />
```

#### Forward Ref (for shadcn/ui compatibility)

```tsx
const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, ...props }, ref) => (
    <button ref={ref} className={cn(baseStyles, className)} {...props} />
  )
)
Button.displayName = 'Button'
```

## Key Components

| Component | Type | Purpose |
|-----------|------|---------|
| `dashboard-shell.tsx` | Client | Main layout wrapper (sidebar, header, navigation) |
| `notification-center.tsx` | Client | Full notification management UI |
| `notification-item.tsx` | Client | Single notification row |
| `notification-detail-dialog.tsx` | Client | Notification detail modal |
| `search-service.ts` | Client (class) | Search API wrapper |
| `use-notification-unread-count.ts` | Client (hook) | Badge count polling |
| `public-header.tsx` | Server | Public pages header |
| `theme-provider.tsx` | Client | Dark mode context |
| `lang-provider.tsx` | Client | i18n context |
| `action-feedback.tsx` | Client | Toast/snackbar |
| `loader-button.tsx` | Client | Button with loading state |
| `skeleton-grid.tsx` | Server | Loading placeholders |
| `admin/*` | Mixed | Admin dashboard components |

## Dashboard Shell (`dashboard-shell.tsx`)

**Critical component** — wraps all dashboard pages.

**Props:**
```tsx
interface DashboardShellProps {
  children: React.ReactNode
  role?: 'client' | 'vendor' | 'admin' | 'collaborateur'
  session?: DashboardUser | null
  status?: 'loading' | 'authenticated' | 'unauthenticated'
  navGroups?: DashboardNavGroup[]
  permissions?: Set<string>
  headerActions?: React.ReactNode
  subscriptionStatus?: VendorSubscriptionStatus
  promoStatus?: VendorPromoStatus
  accessSource?: 'subscription' | 'promo' | 'none'
}
```

**Responsibilities:**
- Sidebar navigation (role-based)
- Header actions (primary/secondary)
- Notifications badge (uses `useNotificationUnreadCount`)
- User profile menu
- Vendor access warnings (subscription/promo)
- Mobile responsive (drawer)

**Conventions:**
- `linkPrefetch = false` for vendor role (prevents speculative renders)
- `useNotificationUnreadCount` called at top level
- Navigation groups for admin/collaborateur, flat for client/vendor

## Notification Center (`notification-center.tsx`)

**Complex client component** — full notification management.

**State:**
- `notifications`, `unreadCount`, `counts`, `pagination`
- `tab` (all/unread/archived), `searchQuery`, `page`
- `selectedIds`, `bulkMode`, `detailNotification`
- `loading`, `exporting`, `loadError`, `actionError`
- `pendingIds` (mutation tracking)

**Patterns:**
- `AbortController` for request cancellation
- Sequence numbers to ignore stale responses
- `Promise.allSettled` not used — sequential mutations with `syncAfterMutation`
- `dispatchNotificationsUpdated()` for cross-tab sync

**API Calls:**
- `GET /api/notifications` — list with filters/pagination
- `GET /api/notifications/unread` — badge count only
- `PATCH /api/notifications` — mark read/unread/archive
- `DELETE /api/notifications/[id]` — single delete
- `POST /api/notifications/bulk` — bulk archive/delete/mark-read
- `GET /api/notifications/export` — CSV export

## Testing

- Unit tests: `__tests__/` (if exists)
- Manual: Desktop/tablet/mobile, light/dark, all roles
- Load test: `load-test/scenarios/03-notifications-badge.js`

## Prohibited

- ❌ Direct database imports (use lib/ services)
- ❌ `any` types
- ❌ Inline styles (use Tailwind)
- ❌ `console.log` in production code
- ❌ Modifying shadcn/ui components directly (extend via wrapper)