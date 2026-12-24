# GazPoints Load Tests (k6)

Tests de charge pour valider les hypothèses de l'audit performance avant corrections Phase 1.

## Prérequis

```bash
# Installer k6
# macOS: brew install k6
# Windows: choco install k6
# Linux: https://k6.io/docs/getting-started/installation/

# Depuis le repo racine
cd load-test
npm install  # pour les scripts npm (optionnel, k6 est binaire standalone)
```

## Configuration Environnement

Créer `.env.local` ou exporter les variables :

```bash
export BASE_URL=https://staging.gazpoints.com
export ADMIN_EMAIL=admin@staging.gazpoints.com
export ADMIN_PASSWORD=***
export CLIENT_EMAIL=client@staging.gazpoints.com
export CLIENT_PASSWORD=***
export VENDOR_EMAIL=vendor@staging.gazpoints.com
export VENDOR_PASSWORD=***
export TEST_DISPO_ID=uuid-disponibilite-avec-stock
export TEST_POINT_ID=uuid-point-de-vente
```

## Lancer les Tests

### Test de fumée (validation rapide)
```bash
k6 run --vus 5 --duration 30s scenarios/01-search-public.js
```

### Tests individuels
```bash
# Recherche publique (C-01)
k6 run -e BASE_URL=https://staging.gazpoints.com scenarios/01-search-public.js

# Recherche authentifiée
k6 run -e BASE_URL=... -e CLIENT_EMAIL=... -e CLIENT_PASSWORD=... scenarios/02-search-auth.js

# Notifications badge (C-02) - 170 req/s pendant 10 min
k6 run -e BASE_URL=... -e CLIENT_EMAIL=... -e CLIENT_PASSWORD=... scenarios/03-notifications-badge.js

# Dashboard Admin (H-02)
k6 run -e BASE_URL=... -e ADMIN_EMAIL=... -e ADMIN_PASSWORD=... scenarios/04-admin-dashboard.js

# Analytics (H-01)
k6 run -e BASE_URL=... -e ADMIN_EMAIL=... -e ADMIN_PASSWORD=... scenarios/05-admin-analytics.js

# Création réservation (H-06)
k6 run -e BASE_URL=... -e CLIENT_EMAIL=... -e CLIENT_PASSWORD=... -e TEST_DISPO_ID=... scenarios/06-reservation-create.js
```

### Suite complète (tous scénarios parallèles)
```bash
k6 run -e BASE_URL=... -e ADMIN_EMAIL=... -e ADMIN_PASSWORD=... -e CLIENT_EMAIL=... -e CLIENT_PASSWORD=... k6.config.js
```

## Interprétation des Résultats

### Seuils Phase 1 (Go/No-Go)

| Scénario | Métrique | Seuil | Action si échec |
|----------|----------|-------|-----------------|
| Search Public | `http_req_duration p(95)` | < 800ms | Revoir `LIMIT` + index avant Phase 1 |
| Search Auth | `http_req_duration p(95)` | < 1000ms | Idem + cache auth |
| Notifications | `http_req_duration p(95)` | < 200ms | Prioriser SSE (P1.4) |
| Admin Dashboard | `http_req_duration p(95)` | < 1500ms | Confirmer agrégation KPI (P2.1) |
| Admin Analytics | `http_req_duration p(95)` | < 3000ms | Confirmer agrégation SQL (P2.3) |
| Reservation Create | `http_req_duration p(95)` | < 2000ms | Optimiser ensureUniqueCode (H-06) |
| Global | `http_req_failed` | < 1% | Investiguer erreurs 5xx |
| Global | `checks` | > 99% | Corriger assertions |

### Métriques à Surveiller (Grafana/Datadog)

- **Neon CPU** : Doit rester < 50% pendant test notifications
- **Vercel Function Duration** : p95 par endpoint
- **Vercel Memory** : Surtout analytics (risque OOM)
- **DB Connections** : Neon dashboard

## Structure

```
load-test/
├── package.json           # Scripts npm
├── k6.config.js           # Config principale (scénarios + thresholds)
├── lib/
│   ├── config.js          # Config depuis env vars
│   ├── helpers.js         # Utilitaires communs
│   └── auth.js            # Auth Better Auth
└── scenarios/
    ├── 01-search-public.js
    ├── 02-search-auth.js
    ├── 03-notifications-badge.js
    ├── 04-admin-dashboard.js
    ├── 05-admin-analytics.js
    └── 06-reservation-create.js
```

## CI/CD (GitHub Actions exemple)

```yaml
name: Load Test
on:
  workflow_dispatch:
    inputs:
      environment:
        description: 'Staging URL'
        required: true
        default: 'https://staging.gazpoints.com'
jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run k6
        uses: grafana/k6-action@v0.2
        with:
          filename: load-test/k6.config.js
          env: |
            BASE_URL=${{ github.event.inputs.environment }}
            ADMIN_EMAIL=${{ secrets.ADMIN_EMAIL }}
            ADMIN_PASSWORD=${{ secrets.ADMIN_PASSWORD }}
            CLIENT_EMAIL=${{ secrets.CLIENT_EMAIL }}
            CLIENT_PASSWORD=${{ secrets.CLIENT_PASSWORD }}
```

## Dépannage

### "Auth failed"
- Vérifier emails/passwords dans staging
- Better Auth rate-limite les tentatives → attendre entre runs

### "No TEST_DISPO_ID"
- Créer une dispo avec stock en staging
- Ou utiliser TEST_POINT_ID avec dispo disponible

### Timeouts k6
```bash
# Augmenter timeout global
k6 run --timeout 60s scenarios/05-admin-analytics.js
```

### Rate limiting Vercel/Neon
- Réduire VUs ou rate si 429/503
- Contacter support si limites atteintes en staging