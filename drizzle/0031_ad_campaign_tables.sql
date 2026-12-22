-- Migration 0031 : tables campagne publicitaire (nouveau module admin/publicite-platform)
-- Additif uniquement : ne supprime aucune table/donnée existante.
-- Corrige l'absence des tables attendues par le code (ad_campaign/ad_slot/ad_campaign_slot)
-- qui provoquait "relation \"ad_campaign\" does not exist" lors de la création.

CREATE TABLE IF NOT EXISTS "ad_slot" (
  "id" text PRIMARY KEY NOT NULL,
  "label" text NOT NULL,
  "description" text,
  "format_config" jsonb,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "ad_slot_id_idx" ON "ad_slot" ("id");

CREATE TABLE IF NOT EXISTS "ad_campaign" (
  "id" text PRIMARY KEY NOT NULL,
  "title" text,
  "image" text,
  "media_type" text DEFAULT 'image' NOT NULL,
  "link_url" text,
  "slot_ids" text[] DEFAULT '{}'::text[],
  "start_at" timestamp,
  "end_at" timestamp,
  "status" text DEFAULT 'draft' NOT NULL,
  "mode" text DEFAULT 'full_banner' NOT NULL,
  "priority" integer DEFAULT 0,
  "display_order" integer DEFAULT 0,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "ad_campaign_status_idx" ON "ad_campaign" ("status");
CREATE INDEX IF NOT EXISTS "ad_campaign_slot_ids_idx" ON "ad_campaign" USING GIN ("slot_ids");
CREATE INDEX IF NOT EXISTS "ad_campaign_mode_idx" ON "ad_campaign" ("mode");

CREATE TABLE IF NOT EXISTS "ad_campaign_slot" (
  "campaign_id" text NOT NULL REFERENCES "ad_campaign"("id") ON DELETE CASCADE,
  "slot_id" text NOT NULL REFERENCES "ad_slot"("id") ON DELETE CASCADE,
  "created_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "ad_campaign_slot_campaign_idx" ON "ad_campaign_slot" ("campaign_id");
CREATE INDEX IF NOT EXISTS "ad_campaign_slot_slot_idx" ON "ad_campaign_slot" ("slot_id");
CREATE UNIQUE INDEX IF NOT EXISTS "ad_campaign_slot_unique_idx" ON "ad_campaign_slot" ("campaign_id", "slot_id");

-- Emplacements officiels GazPoints (registre central). Idempotent.
INSERT INTO "ad_slot" ("id", "label", "description", "is_active")
VALUES
  ('GP-PUBLIC-01', 'Accueil — sous la zone de recherche', 'Bannière principale sous la recherche de la page d''accueil.', true),
  ('GP-PUBLIC-02', 'Accueil — après "Comment ça marche"', 'Bloc publicitaire après la section explicative.', true),
  ('GP-PUBLIC-03', 'Accueil — section partenaires', 'Grille asymétrique partenaires/sponsors.', true),
  ('GP-PUBLIC-04', 'À propos — après la présentation', 'Bannière de confiance sur la page À propos.', true),
  ('GP-CLIENT-01', 'Dashboard client — bas de page', 'Encart discret en bas du tableau de bord client.', true),
  ('GP-VENDOR-01', 'Dashboard vendeur — bas de page', 'Encart discret en bas du tableau de bord vendeur.', true)
ON CONFLICT ("id") DO NOTHING;

-- Aligne la FK publicite_event.publicite_id sur ad_campaign (le code lit/écrit des campagnes ad_campaign).
-- Garde-fou additif : uniquement si la contrainte legacy existe.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'publicite_event' AND constraint_name = 'publicite_event_publicite_id_fkey'
  ) THEN
    ALTER TABLE "publicite_event" DROP CONSTRAINT "publicite_event_publicite_id_fkey";
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public' AND table_name = 'publicite_event' AND constraint_name = 'publicite_event_publicite_id_ad_campaign_fkey'
  ) THEN
    ALTER TABLE "publicite_event"
      ADD CONSTRAINT "publicite_event_publicite_id_ad_campaign_fkey"
      FOREIGN KEY ("publicite_id") REFERENCES "ad_campaign"("id") ON DELETE CASCADE;
  END IF;
END $$;
