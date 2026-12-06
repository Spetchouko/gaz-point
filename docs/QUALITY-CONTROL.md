# Quality Control Strategy — GazPoints

## Overview

This document defines the quality control strategy for GazPoints. It covers detection, diagnosis, correction, and prevention of anomalies across frontend, backend, database, and business features.

## Quality Gates (Mandatory)

Every change must pass these gates before merge:

| Gate | Command | Threshold |
|------|---------|-----------|
| TypeScript | `pnpm typecheck` | 0 errors |
| ESLint | `pnpm lint` | 0 errors (warnings allowed) |
| Unit/Integration Tests | `pnpm test` | 100% pass |
| Build | `pnpm build` | Success |
| Manual Verification | Browser test | Desktop, tablet, mobile, light/dark |

**No exceptions.** If a gate fails, the change is not ready.

## Anomaly Detection Strategy

### A. Frontend Detection

| Check | Tool | Frequency | Action on Failure |
|-------|------|-----------|-------------------|
| TypeScript errors | `tsc --noEmit` | Pre-commit, CI | Block merge |
| ESLint errors | `eslint` | Pre-commit, CI | Block merge |
| React Hooks violations | `eslint-plugin-react-hooks` | Lint | Fix immediately |
| Unused imports/vars | `@typescript-eslint/no-unused-vars` | Lint | Remove or prefix `_` |
| `any` types | `@typescript-eslint/no-explicit-any` | Lint | Replace with proper types |
| Bundle size | `next build` output | CI | Alert if > threshold |
| Runtime errors | Sentry (prod) | Continuous | Page owner notified |
| Accessibility | axe-core (Playwright) | PR, weekly | Fix WCAG AA violations |

### B. Backend Detection

| Check | Tool | Frequency | Action on Failure |
|-------|------|-----------|-------------------|
| API route errors | Structured logging | Continuous | Alert on 5xx rate > 1% |
| Validation errors | Zod schemas | Per request | Return 400 with details |
| Auth/permission errors | Better Auth + guards | Per request | Return 401/403 |
| Slow queries | Neon query timing | Continuous | Alert if p95 > 1s |
| Function timeouts | Vercel logs | Continuous | Alert on timeout |
| Memory usage | Vercel logs | Continuous | Alert if > 80% limit |

### C. Database (Neon + Drizzle) Detection

| Check | Tool | Frequency | Action on Failure |
|-------|------|-----------|-------------------|
| Query count per request | Drizzle logging | Dev, CI | Alert if > 20 |
| Slow query log | Neon insights | Continuous | Optimize + add index |
| Connection errors | Neon metrics | Continuous | Alert on spike |
| Storage growth | Neon dashboard | Weekly | Alert if > 20% MoM |
| Missing indexes | `EXPLAIN ANALYZE` | Schema change | Add in migration |
| N+1 queries | Code review | PR | Batch or join |

### D. Business Feature Detection

| Feature | Key Metrics | Alert Threshold |
|---------|-------------|-----------------|
| Search | p95 latency, error rate | > 800ms, > 1% |
| Reservations | Success rate, latency | < 99%, > 2s |
| Payments | Success rate, webhook delivery | < 99.5%, > 5min |
| Notifications | Delivery rate, badge latency | < 99%, > 500ms |
| Vendor dashboard | Load time, data accuracy | > 2s, any mismatch |
| Admin dashboard | Load time, KPI accuracy | > 3s, any mismatch |

## Anomaly Classification

| Severity | Definition | SLA |
|----------|------------|-----|
| **Critical** | Data loss, security breach, total outage, payment failure | Fix immediately |
| **High** | Major feature broken, significant perf degradation, auth bypass | Fix within 4 hours |
| **Medium** | Minor feature broken, UI bug, non-critical perf issue | Fix within 24 hours |
| **Low** | Cosmetic, minor UX improvement, tech debt | Next sprint |

## Correction Process

1. **Detect** → Alert fires or developer notices
2. **Reproduce** → Minimal reproduction case (test or script)
3. **Diagnose** → Root cause analysis (not symptoms)
4. **Fix** → Minimal targeted change
5. **Verify** → Run quality gates + manual test
6. **Document** → Add to `docs/KNOWN-ISSUES.md`
7. **Prevent** → Add test, lint rule, or monitoring

**Never:**
- Mask errors with fallbacks
- Delete error messages
- Disable lint/typecheck to "make it work"
- Modify production data to fix a bug

## Prevention Mechanisms

### Code Level
- **TypeScript strict mode** (enable when errors fixed)
- **ESLint rules** for React hooks, unused vars, `any` types
- **Zod schemas** for all API inputs
- **Drizzle relations** for type-safe queries
- **React hooks exhaustive-deps** enforced

### Process Level
- **PR template** with quality gate checklist
- **Code review** by different author
- **Fresh model review** (`/check review`) for significant changes
- **Load testing** before perf-sensitive releases
- **Staging verification** for every deploy

### Monitoring Level
- **Sentry** for frontend errors
- **Vercel Analytics** for Core Web Vitals
- **Neon Insights** for query performance
- **Custom health endpoint** `/api/auth/health`
- **Synthetic checks** for critical user flows

## Testing Strategy

### Unit Tests (`__tests__/`)
- Pure functions, utilities, validators
- Run: `pnpm test` (tsx files)
- Target: > 80% coverage on lib/

### Integration Tests
- API routes with test database
- Database operations (Drizzle)
- Auth flows

### E2E Tests (Playwright) — When Available
- Critical user flows: search, reservation, payment, auth
- Cross-browser: Chromium, Firefox, WebKit
- Mobile viewports
- Run in CI on PR

### Load Tests (k6) — `load-test/`
- Search (public + auth)
- Notifications badge polling
- Admin dashboard
- Analytics
- Reservation creation
- Run before perf releases

## Documentation Maintenance

| Doc | Updated By | Frequency |
|-----|------------|-----------|
| `AGENTS.md` (root) | `/sync` | On convention change |
| `docs/QUALITY-CONTROL.md` | Team | Quarterly or process change |
| `docs/KNOWN-ISSUES.md` | Developer fixing issue | Immediately on fix |
| `docs/ARCHITECTURE.md` | `/architect` | On architecture change |
| `docs/specs/*.md` | `/architect` | Per feature |
| `docs/scope/scope.md` | `/scope` | Per slice |

## Escalation

| Situation | Escalate To |
|-----------|-------------|
| Critical production issue | On-call + tech lead |
| Security vulnerability | Security team + CTO |
| Data corruption | DBA + tech lead |
| Repeated quality gate failures | Team retrospective |

## Metrics Dashboard (Target)

| Metric | Target | Current |
|--------|--------|---------|
| TypeScript errors | 0 | 40+ (masked) |
| ESLint errors | 0 | 12 |
| Test pass rate | 100% | Unknown |
| Build success rate | 100% | 100% (with ignoreBuildErrors) |
| API p95 latency | < 500ms | ~600-2000ms |
| Neon CPU (peak) | < 50% | ~80% |
| Function timeout rate | 0% | ~2% |
| Deployment frequency | Daily | On demand |
| Mean time to recovery | < 30min | Unknown |