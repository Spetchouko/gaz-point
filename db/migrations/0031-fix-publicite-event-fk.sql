-- Migration 0031 (réconciliée) : publicite_event.publicite_id référence
-- désormais ad_campaign(id) au lieu de publicite(id).
--
-- PRÉREQUIS : migration 0030 appliquée (table ad_campaign existante).
-- NON DESTRUCTIF : aucune ligne de publicite_event n'est supprimée.
--
-- Garde-fou : si des événements historiques référencent un identifiant absent
-- de ad_campaign (ancienne table publicite), la migration s'arrête avec une
-- erreur explicite afin de préserver ces données et permettre une reprise
-- manuelle. Sur la base actuelle, publicite contient 0 ligne.

-- 1. Vérifier qu'aucun événement ne deviendrait orphelin.
DO $$
DECLARE
  orphan_count bigint;
BEGIN
  SELECT count(*) INTO orphan_count
  FROM "publicite_event" e
  WHERE NOT EXISTS (
    SELECT 1 FROM "ad_campaign" c WHERE c."id" = e."publicite_id"
  );

  IF orphan_count > 0 THEN
    RAISE EXCEPTION
      'Migration 0031 interrompue : % événement(s) publicite_event référencent des identifiants absents de ad_campaign. Aucune donnée supprimée.',
      orphan_count;
  END IF;
END $$;

-- 2. Remplacer toute clé étrangère existante sur publicite_event.publicite_id.
DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'publicite_event'::regclass
      AND contype = 'f'
      AND pg_get_constraintdef(oid) ILIKE '%(publicite_id)%'
  LOOP
    EXECUTE format('ALTER TABLE "publicite_event" DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'publicite_event'::regclass
      AND conname = 'publicite_event_publicite_id_fkey'
  ) THEN
    ALTER TABLE "publicite_event"
      ADD CONSTRAINT "publicite_event_publicite_id_fkey"
      FOREIGN KEY ("publicite_id") REFERENCES "ad_campaign" ("id") ON DELETE CASCADE;
  END IF;
END $$;

-- 3. Index composite pour les statistiques par campagne, type et date.
CREATE INDEX IF NOT EXISTS "publicite_event_campaign_type_created_idx"
  ON "publicite_event" ("publicite_id", "event_type", "created_at");
