-- Migration 0024: Table des tarifs de services par marque et grammage
--
-- Crée la table point_de_vente_tarif qui permet d'enregistrer plusieurs
-- tarifs par service et par grammage pour chaque point de vente.
-- Une combinaison point_de_vente + service_type + brand + format est unique.
--
-- Non destructif : crée uniquement une nouvelle table, ne modifie aucune
-- donnée existante. Les anciennes colonnes de prix unique
-- (exchange_fee, gas_sale_fee, consigne_fee) sont conservées pour
-- rétrocompatibilité.

CREATE TABLE IF NOT EXISTS point_de_vente_tarif (
  id text PRIMARY KEY,
  point_de_vente_id text NOT NULL
    REFERENCES point_de_vente (id) ON DELETE CASCADE,
  service_type text NOT NULL, -- 'consigne' | 'gas_sale'
  brand text NOT NULL, -- marque de la bouteille
  format text NOT NULL, -- grammage ex: '6 kg', '12,5 kg'
  price integer NOT NULL, -- prix en FCFA
  created_at timestamp DEFAULT NOW() NOT NULL,
  updated_at timestamp DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS point_de_vente_tarif_point_idx
  ON point_de_vente_tarif (point_de_vente_id);

CREATE INDEX IF NOT EXISTS point_de_vente_tarif_service_idx
  ON point_de_vente_tarif (service_type);

CREATE UNIQUE INDEX IF NOT EXISTS point_de_vente_tarif_unique_idx
  ON point_de_vente_tarif (point_de_vente_id, service_type, brand, format);
