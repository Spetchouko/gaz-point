-- Migration 0029 : Centralisation des marques de gaz (table brand)
--
-- 1. Ajout de la colonne `status` sur la table `brand` :
--    - 'active' : marque disponible dans les listes déroulantes
--    - 'pending' : nouvelle marque proposée, en attente de validation admin
-- 2. Mise à jour des marques existantes en statut 'active'
-- 3. Insertion des marques officielles manquantes pour atteindre
--    le catalogue de référence des 14 marques GazPoints.
--
-- Non destructif : aucune donnée existante (disponibilite.brand,
-- point_de_vente.brands, point_de_vente_tarif.brand) n'est modifiée.

-- 1. Ajout de la colonne status
ALTER TABLE "brand"
  ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'active';

-- 2. Mise à jour des marques existantes en statut 'active'
UPDATE "brand"
SET "status" = 'active'
WHERE "status" IS NULL OR "status" = '';

-- 3. Insertion des marques officielles de référence (14 marques)
--    ON CONFLICT sur name_key évite les doublons avec les marques
--    déjà présentes (ex: 'Tradex Gaz' existant vs 'Tradex' nouveau).
INSERT INTO "brand" ("id", "name", "name_key", "status") VALUES
  ('brand-totalenergies', 'TotalEnergies', 'totalenergies', 'active'),
  ('brand-tradex', 'Tradex', 'tradex', 'active'),
  ('brand-bocom', 'Bocom', 'bocom', 'active'),
  ('brand-ola-gaz', 'Ola Gaz', 'ola gaz', 'active'),
  ('brand-afrigaz', 'AfriGaz', 'afrigaz', 'active'),
  ('brand-camgaz', 'CamGaz', 'camgaz', 'active'),
  ('brand-glocal-gaz', 'Glocal Gaz', 'glocal gaz', 'active'),
  ('brand-sctm', 'SCTM', 'sctm', 'active'),
  ('brand-blessing', 'Blessing', 'blessing', 'active'),
  ('brand-mrs', 'MRS', 'mrs', 'active'),
  ('brand-green-oil', 'Green Oil', 'green oil', 'active'),
  ('brand-petrolex', 'Petrolex', 'petrolex', 'active'),
  ('brand-neptune-oil', 'Neptune Oil', 'neptune oil', 'active'),
  ('brand-pleingaz', 'PleinGaz', 'pleingaz', 'active')
ON CONFLICT ("name_key") DO NOTHING;

-- Index sur status pour les requêtes de filtrage par statut
CREATE INDEX IF NOT EXISTS "brand_status_idx" ON "brand" ("status");
