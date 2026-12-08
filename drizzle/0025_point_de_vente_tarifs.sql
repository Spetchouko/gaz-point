-- Tarifs de services par marque et grammage pour un point de vente.
--
-- Remplace le système de prix unique (consigneFee, gasSaleFee) par des tarifs
-- configurables individuellement par marque + grammage pour deux services :
--   - 'consigne'  : consignation / échange de bouteilles
--   - 'gas_sale'  : vente de bouteilles complètes (bouteille chargée)
--
-- Chaque tarif lie un point de vente, un type de service, une marque, un
-- grammage et un prix en FCFA. L'unicité (point_de_vente_id, service_type,
-- brand, format) empêche les doublons.
CREATE TABLE IF NOT EXISTS "point_de_vente_tarif" (
  "id" text PRIMARY KEY NOT NULL,
  "point_de_vente_id" text NOT NULL REFERENCES "point_de_vente"("id") ON DELETE CASCADE,
  "service_type" text NOT NULL,
  "brand" text NOT NULL,
  "format" text NOT NULL,
  "price" integer NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "point_de_vente_tarif_unique_idx"
  ON "point_de_vente_tarif" ("point_de_vente_id", "service_type", "brand", "format");
CREATE INDEX IF NOT EXISTS "point_de_vente_tarif_point_idx"
  ON "point_de_vente_tarif" ("point_de_vente_id");
CREATE INDEX IF NOT EXISTS "point_de_vente_tarif_service_idx"
  ON "point_de_vente_tarif" ("service_type");
