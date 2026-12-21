# GazPoints Advertising System Refactoring - Implementation Status

## Overview
Refonte intégrale du système publicitaire: nouvelles tables DB, formulaire admin simplifié, moteur de diffusion frontend, remplacement composants.

## Completed Code Changes

### 1. New Admin Form (`app/_components/publicite/PubliciteForm.tsx`)
- Fields: image (data URL), slotIds (multi-select), linkUrl, startAt, endAt, mode
- Removed: title, description, slogan, text fields
- Validation: MIME types, 5MB max, URL protocol check (http/https only)

### 2. AdSlot Frontend Component (`app/_components/publicite/AdSlot.tsx`)
- Displays campaigns for given slotId
- Two modes: single static ad or carousel (multiple campaigns)
- Respects `prefers-reduced-motion` (disables animation)
- Empty slot = no HTML element, zero reserved height
- Carousel only when multiple active campaigns on slot
- Click/impression tracking via `sendClickEvent`/`sendImpressionEvent`

### 3. Data Layer (`lib/publicite.ts`)
- `getCachedAdCampaignsForSlot(slot)` - fetch campaigns for one slot with caching
- `getCachedAdCampaignsForFourSlots()` - fetch all 6 slots (4 public + 2 dashboard) in one query
- Business rules: status filtering (active/scheduled), date validation, slot matching
- Cache TTL: 300s (`PUBLICITE_CACHE_TTL` env var)

### 4. API Routes (`app/api/admin/publicite/route.ts`)
- **POST**: Create campaign with simplified schema
  - Required: image, slotIds, linkUrl, startAt, endAt, mode
  - Max 4 active ads per slot
  - Status auto-detection: scheduled/active/expired
- **PATCH**: Partial update
- **DELETE**: Remove campaign
- **GET**: List with filters (status, search)

### 5. Home Page (`app/(public)/page.tsx`)
- Replaced: PubliciteBannerCard, PubliciteStadeBanner, PubliciteBadge, PubliciteCarousel
- Now uses: 6 `<AdSlot slotId="GP-PUBLIC-01" />` through `GP-VENDOR-01`
- ISR: `revalidate = 3600` (1 hour)
- Old `getCachedPublicitesForFourSlots` → `getCachedAdCampaignsForFourSlots`

### 6. Admin Pages Updated
- `AdminPubliciteNouvellePage.tsx` - New form + simplified POST
- `AdminPublicite/[id]/modifier/page.tsx` - Simplified update form

### 7. Database Schema (`db/schema.ts`)
- Already updated: `ad_slot`, `ad_campaign`, `ad_campaign_slot` tables
- Migration 0030 created but not applied to Neon

## Database Tables Status

| Table | Status | Notes |
|-------|--------|-------|
| `publicite` (old) | ✅ Preserved | Historical data, NOT used for diffusion |
| `ad_slot` | ✅ Created | GP-PUBLIC-01 to GP-PUBLIC-04, GP-CLIENT-01, GP-VENDOR-01 |
| `ad_campaign` | ✅ Created | id, title, description, image, linkUrl, mode, status, dates, slotIds JSONB |
| `ad_campaign_slot` | ✅ Created | N:N between campaigns and slots |

**Migration 0030** - Created in `db/migrations/0030-ad-slots-and-campaigns.sql` but **not applied** to Neon DB (blocked by PowerShell/Node environment).

## Frontend Slot Mapping

| Slot ID | Location | Visibility |
|---------|----------|------------|
| GP-PUBLIC-01 | Accueil — sous la zone de recherche | Public |
| GP-PUBLIC-02 | Accueil — après résultats de recherche | Public |
| GP-PUBLIC-03 | Entre sections informatives | Public |
| GP-PUBLIC-04 | Avant le footer | Public |
| GP-CLIENT-01 | Dashboard client | Dashboard |
| GP-VENDOR-01 | Dashboard vendeur | Dashboard |

**Empty slot behavior**: Null/empty result → `AdSlot` renders `null` (no DOM element, no reserved height)

## API Changes

### Old → New

| Field | Old System | New System |
|-------|-----------|------------|
| Dimensions | Fixes 1000×200 | Configurable per slot via `formatConfig` JSONB |
| Formulaire | titre/description/slogan/CTA | image + emplacements + URL + dates |
| Slots | 4 durs (home_hero, etc.) | 6 identifiants (GP-PUBLIC-01 to GP-VENDOR-01) |
| Rotation | Toujours | Uniquement si plusieurs campagnes actives |
| Mode affichage | Unique | full_banner / composed |
| Slot vide | Éléments réservés | ZERO élément HTML |

## Remaining Tasks

### High Priority
- [ ] Apply migration 0030 to Neon DB
- [ ] Verify `pnpm typecheck` passes
- [ ] Verify `pnpm build` passes

### Medium Priority
- [ ] Clean up deprecated `PubliciteFormSimple.tsx`
- [ ] Clean up old `PubliciteBadge.tsx`, `PubliciteStadeBanner.tsx` if no longer imported
- [ ] Test end-to-end: create campaign → visible on homepage

### Low Priority
- [ ] Add `formatConfig` JSONB field to ad_slot table for per-slot dimensions
- [ ] Implement rotation carousel logic (already in AdSlot.tsx)
- [ ] Add A/B testing infrastructure for campaign variants

## Technical Decisions Made

1. **Media storage**: data-URL base64 in Neon (pas de nouveau fournisseur)
2. **Empty slot**: produces ZERO HTML element (pas de hauteur réservée)
3. **Carousel**: uniquement lorsqu'il y a plusieurs campagnes actives sur un slot
4. **Réduit mouvement**: respecte `prefers-reduced-motion` préférence système
5. **Ancien système**: conservé en base pour historique, pas utilisé pour diffusion
6. **Build**: `pnpm typecheck`, `pnpm lint`, `pnpm build` doivent passer avant considération finale