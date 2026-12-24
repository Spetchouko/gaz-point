-- Migration 0022: Ajout du service de consigne aux points de vente
--
-- Ajoute les colonnes permettant de gérer le service "Consigne de bouteilles"
-- de maničre indépendante pour chaque point de vente.
-- Aucune donnée existante n'est modifiée ou supprimée.

-- Colonnes consigne sur point_de_vente
ALTER TABLE point_de_vente
  ADD COLUMN IF NOT EXISTS consigne_enabled boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS consigne_fee integer,
  ADD COLUMN IF NOT EXISTS consigne_brands text[] DEFAULT '{}' NOT NULL,
  ADD COLUMN IF NOT EXISTS consigne_formats text[] DEFAULT '{}' NOT NULL;

-- Colonne consigne sur disponibilite
ALTER TABLE disponibilite
  ADD COLUMN IF NOT EXISTS consigne boolean DEFAULT false NOT NULL;

-- Index sur consigne_enabled pour les requêtes filtrant par ce service
CREATE INDEX IF NOT EXISTS point_de_vente_consigne_enabled_idx
  ON point_de_vente (consigne_enabled);
