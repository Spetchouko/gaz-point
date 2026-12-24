# Documentation — `docs/`

## Purpose

Permanent technical documentation for GazPoints. Source of truth for architecture, quality processes, known issues, and feature specifications.

## Structure

```
docs/
├── AGENTS.md                 # This file
├── ARCHITECTURE.md           # System architecture (data flows, components, scaling)
├── QUALITY-CONTROL.md        # Quality gates, detection, correction, prevention
├── KNOWN-ISSUES.md           # Registry of known anomalies (severity, status, fix)
├── CHARTE-EDITORIALE.md      # Editorial guidelines (French)
├── RECHERCHE-API.md          # Search API documentation
├── scope/
│   └── scope.md              # Product scope, build plan, feature status
├── specs/                    # Feature specifications (from /architect)
│   ├── publicite-module-audit.md
│   ├── 0001-harmoniser-separations-visuelles.md
│   ├── 0003-harmoniser-dashboard-vendeur.md
│   ├── geniuspay-integration.md
│   ├── 0001-dashboard-harmonization.md
│   ├── 0001-dashboard-harmonization-rationale.md
│   ├── publicite-module-changes-summary.md
│   ├── 0005-gestion-reservations-historique-vendeur/
│   │   ├── rationale.md
│   │   └── index.md
│   └── 0004-reconstruction-dashboard-vendeur/
│       ├── rationale.md
│       └── index.md
└── reviews/                  # Code review outputs (from /check review)
    └── MODIFICATION_FINAL_OTP_CONSIGNE_AUTONOMIE.md
```

## Conventions

### File Naming

- **Markdown:** `kebab-case.md` or `UPPER-CASE.md` for top-level
- **Specs:** `NNNN-feature-name.md` (4-digit prefix from scope)
- **Spec folders:** `NNNN-feature-name/` with `index.md` + `rationale.md`

### Content Standards

- **Language:** French (project primary) or English (technical)
- **Structure:** H1 title → TOC → Sections → Examples → Related links
- **Code blocks:** Annotated with language (`typescript`, `sql`, `bash`)
- **Links:** Relative paths, cross-reference related docs
- **Dates:** ISO 8601 (`2026-12-05`) for last updated

### Maintenance

| Doc | Updated By | Trigger |
|-----|------------|---------|
| `ARCHITECTURE.md` | `/architect` | Architecture change |
| `QUALITY-CONTROL.md` | Team | Process change |
| `KNOWN-ISSUES.md` | Developer fixing issue | Immediately on fix |
| `scope/scope.md` | `/scope` | Feature status change |
| `specs/*.md` | `/architect` | New feature / major change |
| `reviews/*.md` | `/check review` | Post-review |

### Spec Format (`specs/`)

Each spec from `/architect` contains:

```markdown
# Feature Name

## Context
Why this feature, what problem it solves.

## Requirements
- Functional requirements
- Non-functional (perf, security, a11y)

## Design Decisions
- Architecture choices
- Data model changes
- API contracts

## Acceptance Criteria
- [ ] Criterion 1
- [ ] Criterion 2

## Build Plan
1. Task 1
2. Task 2

## Rationale (in rationale.md)
Deep dive on trade-offs, alternatives considered.
```

### Review Format (`reviews/`)

Each `/check review` produces:

```markdown
# Review: Feature Name

## Summary
Overall assessment (approve / request changes / reject).

## Findings
### Critical
- Issue requiring fix before merge.

### High
- Significant improvement needed.

### Medium
- Should fix, not blocking.

### Low
- Nice to have.

## Checklist
- [ ] TypeScript clean
- [ ] ESLint clean
- [ ] Tests pass
- [ ] Manual verification done
- [ ] Documentation updated
```

## Prohibited

- ❌ Deleting or overwriting specs/reviews (append-only history)
- ❌ Storing secrets, API keys, or credentials
- ❌ Duplicate content (cross-reference instead)
- ❌ Outdated information (update or mark deprecated)