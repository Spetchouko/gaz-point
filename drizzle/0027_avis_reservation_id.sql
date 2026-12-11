-- Réalignement de la table "avis" sur db/schema.ts.
-- Le commit « notation venteur » a ajouté la colonne reservation_id et ses
-- index au schéma Drizzle sans produire de migration : la colonne n'existe
-- donc pas en base (erreur Neon 42703 sur DELETE /api/depot/[id] et routes
-- admin / rating.create).
-- Migration additive et idempotente, rejouable sans erreur :
-- les avis existants conservent reservation_id à NULL, aucune ligne n'est
-- supprimée ni réécrite.
ALTER TABLE "avis" ADD COLUMN IF NOT EXISTS "reservation_id" text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'avis_reservation_id_reservation_id_fkey'
  ) THEN
    ALTER TABLE "avis"
      ADD CONSTRAINT "avis_reservation_id_reservation_id_fkey"
      FOREIGN KEY ("reservation_id") REFERENCES "reservation" ("id") ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "avis_reservation_id_idx" ON "avis" ("reservation_id");
CREATE UNIQUE INDEX IF NOT EXISTS "avis_vendor_reservation_unique_idx" ON "avis" ("user_id", "reservation_id");

-- L'ancien index unique « un avis par utilisateur » (migration 0020) est
-- remplacé, dans le schéma, par l'unicité par (vendeur, réservation) :
-- sans ce retrait, un vendeur ne pourrait jamais noter un deuxième client.
DROP INDEX IF EXISTS "avis_user_id_unique_idx";
