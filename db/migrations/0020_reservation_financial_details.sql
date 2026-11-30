-- Migration : Ajout des détails financiers aux réservations
-- Conserve les anciennes réservations (colonnes NULL par défaut)

ALTER TABLE reservation
  ADD COLUMN IF NOT EXISTS depot_amount integer,
  ADD COLUMN IF NOT EXISTS reservation_fee integer DEFAULT 500 NOT NULL,
  ADD COLUMN IF NOT EXISTS delivery_fee integer,
  ADD COLUMN IF NOT EXISTS gas_price integer,
  ADD COLUMN IF NOT EXISTS exchange_fee integer,
  ADD COLUMN IF NOT EXISTS gas_sale_fee integer,
  ADD COLUMN IF NOT EXISTS delivery_mode text,
  ADD COLUMN IF NOT EXISTS estimated_pickup_date timestamp without time zone,
  ADD COLUMN IF NOT EXISTS cancellation_deadline timestamp without time zone;

-- Mettre à jour le default de amount (anciennement 1000, maintenant 500)
-- Les anciennes réservations gardent leur valeur existante
ALTER TABLE reservation ALTER COLUMN amount SET DEFAULT 500;

-- Index pour les nouvelles colonnes
CREATE INDEX IF NOT EXISTS reservation_depot_amount_idx ON reservation(depot_amount);
CREATE INDEX IF NOT EXISTS reservation_delivery_mode_idx ON reservation(delivery_mode);
