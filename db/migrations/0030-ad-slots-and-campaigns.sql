-- Migration 0030 (réconciliée) : nouveau système publicitaire GazPoints
--
-- ATTENTION : migration additive uniquement, à appliquer sur la base après
-- validation écrite. Aucune table existante (publicite, publicite_event) n'est
-- supprimée ni modifiée ici (la FK publicite_event est traitée en 0031).
--
-- Contenu :
--   1. ad_slot      : registre central des 6 emplacements GP-*
--   2. ad_campaign  : campagnes publicitaires simplifiées
--   3. ad_campaign_slot : liaison campagne <-> emplacement
--
-- Correctifs par rapport à la version initiale :
--   - suppression de « ON UPDATE now() » (syntaxe PostgreSQL invalide)
--   - suppression de « USING ginn » remplacé par « USING gin (slot_ids) »
--   - ajout de media_type (image | video) et title nullable (aligné sur db/schema.ts)
--   - idempotence complète (IF NOT EXISTS / ON CONFLICT)

-- 1. Registre des emplacements ------------------------------------------------
CREATE TABLE IF NOT EXISTS "ad_slot" (
  "id" text NOT NULL PRIMARY KEY,
  "label" text NOT NULL,
  "description" text,
  "format_config" jsonb,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp(6) NOT NULL DEFAULT now(),
  "updated_at" timestamp(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "ad_slot_id_idx" ON "ad_slot" ("id");

INSERT INTO "ad_slot" ("id", "label", "description", "format_config", "is_active") VALUES
  (
    'GP-PUBLIC-01',
    'Accueil — sous la zone de recherche',
    'Après la zone principale de recherche (bannière large).',
    '{"presentation":"banner","ratio":"16:7","columns":1,"animation":"carousel","lazyLoad":true}'::jsonb,
    true
  ),
  (
    'GP-PUBLIC-02',
    'Accueil — après résultats de recherche',
    'Après la zone des résultats de recherche (carte promo).',
    '{"presentation":"card","ratio":"4:3","columns":1,"animation":"carousel","lazyLoad":true}'::jsonb,
    true
  ),
  (
    'GP-PUBLIC-03',
    'Entre sections informatives',
    'Entre les sections informatives (grille asymétrique).',
    '{"presentation":"asymmetric-grid","ratio":"4:3","columns":3,"animation":"carousel","lazyLoad":true}'::jsonb,
    true
  ),
  (
    'GP-PUBLIC-04',
    'Accueil — avant le footer',
    'Avant le pied de page (carrousel discret).',
    '{"presentation":"banner","ratio":"4:3","columns":1,"animation":"carousel","lazyLoad":true}'::jsonb,
    true
  ),
  (
    'GP-CLIENT-01',
    'Dashboard client',
    'Vue d''ensemble client — affichage discret.',
    '{"presentation":"banner","ratio":"4:3","columns":1,"animation":"carousel","lazyLoad":true}'::jsonb,
    true
  ),
  (
    'GP-VENDOR-01',
    'Dashboard vendeur',
    'Vue d''ensemble vendeur — affichage discret.',
    '{"presentation":"banner","ratio":"4:3","columns":1,"animation":"carousel","lazyLoad":true}'::jsonb,
    true
  )
ON CONFLICT ("id") DO UPDATE SET
  "label" = EXCLUDED."label",
  "description" = EXCLUDED."description",
  "format_config" = EXCLUDED."format_config",
  "updated_at" = now();

-- 2. Campagnes publicitaires --------------------------------------------------
CREATE TABLE IF NOT EXISTS "ad_campaign" (
  "id" text NOT NULL PRIMARY KEY,
  "title" text,
  "image" text,
  "media_type" text NOT NULL DEFAULT 'image',
  "link_url" text,
  "slot_ids" text[] DEFAULT '{}'::text[],
  "start_at" timestamp(6),
  "end_at" timestamp(6),
  "status" text NOT NULL DEFAULT 'draft',
  "mode" text NOT NULL DEFAULT 'full_banner',
  "priority" integer DEFAULT 0,
  "display_order" integer DEFAULT 0,
  "created_at" timestamp(6) NOT NULL DEFAULT now(),
  "updated_at" timestamp(6) NOT NULL DEFAULT now()
);

-- Réconciliation si une table partielle issue de l'ancienne migration existe.
ALTER TABLE "ad_campaign" ADD COLUMN IF NOT EXISTS "media_type" text NOT NULL DEFAULT 'image';
ALTER TABLE "ad_campaign" ADD COLUMN IF NOT EXISTS "slot_ids" text[] DEFAULT '{}'::text[];
ALTER TABLE "ad_campaign" ADD COLUMN IF NOT EXISTS "mode" text NOT NULL DEFAULT 'full_banner';
ALTER TABLE "ad_campaign" ADD COLUMN IF NOT EXISTS "priority" integer DEFAULT 0;
ALTER TABLE "ad_campaign" ADD COLUMN IF NOT EXISTS "display_order" integer DEFAULT 0;
ALTER TABLE "ad_campaign" ADD COLUMN IF NOT EXISTS "created_at" timestamp(6) NOT NULL DEFAULT now();
ALTER TABLE "ad_campaign" ADD COLUMN IF NOT EXISTS "updated_at" timestamp(6) NOT NULL DEFAULT now();
ALTER TABLE "ad_campaign" ALTER COLUMN "title" DROP NOT NULL;
ALTER TABLE "ad_campaign" ALTER COLUMN "slot_ids" SET DEFAULT '{}'::text[];
ALTER TABLE "ad_campaign" ALTER COLUMN "media_type" SET DEFAULT 'image';

CREATE INDEX IF NOT EXISTS "ad_campaign_status_idx" ON "ad_campaign" ("status");
CREATE INDEX IF NOT EXISTS "ad_campaign_mode_idx" ON "ad_campaign" ("mode");
CREATE INDEX IF NOT EXISTS "ad_campaign_slot_ids" ON "ad_campaign" USING gin ("slot_ids");

-- 3. Liaison campagne <-> emplacement ----------------------------------------
CREATE TABLE IF NOT EXISTS "ad_campaign_slot" (
  "campaign_id" text NOT NULL,
  "slot_id" text NOT NULL,
  "created_at" timestamp(6) NOT NULL DEFAULT now(),
  CONSTRAINT "ad_campaign_slot_pkey" PRIMARY KEY ("campaign_id", "slot_id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ad_campaign_slot_campaign_id_fkey'
  ) THEN
    ALTER TABLE "ad_campaign_slot"
      ADD CONSTRAINT "ad_campaign_slot_campaign_id_fkey"
      FOREIGN KEY ("campaign_id") REFERENCES "ad_campaign" ("id") ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ad_campaign_slot_slot_id_fkey'
  ) THEN
    ALTER TABLE "ad_campaign_slot"
      ADD CONSTRAINT "ad_campaign_slot_slot_id_fkey"
      FOREIGN KEY ("slot_id") REFERENCES "ad_slot" ("id") ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "ad_campaign_slot_campaign_idx" ON "ad_campaign_slot" ("campaign_id");
CREATE INDEX IF NOT EXISTS "ad_campaign_slot_slot_idx" ON "ad_campaign_slot" ("slot_id");
CREATE UNIQUE INDEX IF NOT EXISTS "ad_campaign_slot_unique_idx" ON "ad_campaign_slot" ("campaign_id", "slot_id");

COMMENT ON TABLE "ad_slot" IS 'Registre centralisé des emplacements publicitaires GazPoints';
COMMENT ON TABLE "ad_campaign" IS 'Campagnes publicitaires simplifiées GazPoints';
COMMENT ON TABLE "ad_campaign_slot" IS 'Liaison campagne / emplacement (beaucoup contre beaucoup)';
