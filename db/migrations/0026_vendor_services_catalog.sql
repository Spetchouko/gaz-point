-- Migration 0026 : « Mes services » vendeur (livraison, échange, bouteille complète)
--
-- 1. Colonne delivery_description sur point_de_vente : conditions de livraison
--    saisies par le vendeur (facultatif, nullable).
-- 2. Table gas_format : catalogue durable des grammages, équivalent de la
--    table brand existante pour les marques. Unicité sur name_key normalisé
--    (casse et espaces ignorés).
-- 3. Seed des marques officielles et des grammages initiaux du sélecteur.
-- 4. Clés normalisées brand_key / format_key sur point_de_vente_tarif et
--    index unique sur (point, service, brand_key, format_key) : une seule
--    configuration par combinaison marque + grammage, quelle que soit la
--    casse ou les espaces saisis.
--
-- Non destructif pour les données métier : les doublons normalisés
-- éventuels (impossibles via l'API, qui réutilise la ligne existante) sont
-- résorbés en conservant la ligne la plus ancienne de chaque combinaison.

ALTER TABLE "point_de_vente"
  ADD COLUMN IF NOT EXISTS "delivery_description" text;

CREATE TABLE IF NOT EXISTS "gas_format" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "name_key" text NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "gas_format_name_key_idx"
  ON "gas_format" ("name_key");

INSERT INTO "brand" ("id", "name", "name_key") VALUES
  ('brand-tradex-gaz', 'Tradex Gaz', 'tradex gaz'),
  ('brand-sctm-gaz', 'SCTM Gaz', 'sctm gaz'),
  ('brand-totalenergies', 'TotalEnergies', 'totalenergies'),
  ('brand-bocom', 'Bocom', 'bocom'),
  ('brand-green-oil', 'Green Oil', 'green oil'),
  ('brand-afrigaz', 'AfriGaz', 'afrigaz'),
  ('brand-neptune-gaz', 'Neptune Gaz', 'neptune gaz'),
  ('brand-ola-gaz', 'Ola Gaz', 'ola gaz'),
  ('brand-mrs', 'MRS', 'mrs'),
  ('brand-pleingaz', 'PleinGaz', 'pleingaz')
ON CONFLICT ("name_key") DO NOTHING;

INSERT INTO "gas_format" ("id", "name", "name_key") VALUES
  ('format-6-kg', '6 kg', '6 kg'),
  ('format-12-5-kg', '12,5 kg', '12,5 kg'),
  ('format-15-kg', '15 kg', '15 kg'),
  ('format-25-kg', '25 kg', '25 kg'),
  ('format-32-kg', '32 kg', '32 kg'),
  ('format-35-kg', '35 kg', '35 kg'),
  ('format-50-kg', '50 kg', '50 kg')
ON CONFLICT ("name_key") DO NOTHING;

ALTER TABLE "point_de_vente_tarif"
  ADD COLUMN IF NOT EXISTS "brand_key" text;

ALTER TABLE "point_de_vente_tarif"
  ADD COLUMN IF NOT EXISTS "format_key" text;

UPDATE "point_de_vente_tarif"
SET "brand_key" = lower(regexp_replace(btrim("brand"), '\s+', ' ', 'g')),
    "format_key" = lower(regexp_replace(btrim("format"), '\s+', ' ', 'g'))
WHERE "brand_key" IS NULL OR "format_key" IS NULL;

DELETE FROM "point_de_vente_tarif" a
USING "point_de_vente_tarif" b
WHERE a."point_de_vente_id" = b."point_de_vente_id"
  AND a."service_type" = b."service_type"
  AND a."brand_key" = b."brand_key"
  AND a."format_key" = b."format_key"
  AND a."id" <> b."id"
  AND (a."created_at" > b."created_at"
       OR (a."created_at" = b."created_at" AND a."id" > b."id"));

ALTER TABLE "point_de_vente_tarif"
  ALTER COLUMN "brand_key" SET NOT NULL;

ALTER TABLE "point_de_vente_tarif"
  ALTER COLUMN "format_key" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "point_de_vente_tarif_key_unique_idx"
  ON "point_de_vente_tarif" ("point_de_vente_id", "service_type", "brand_key", "format_key");
