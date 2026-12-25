-- 0032_add_coordinates_to_point_de_vente.sql
-- Ajoute les coordonnées géographiques (latitude/longitude) aux points de vente.
-- Cette migration est additive : aucune donnée n'est supprimée.

ALTER TABLE point_de_vente ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE point_de_vente ADD COLUMN IF NOT EXISTS longitude double precision;

-- Index optionnel pour les requêtes géographiques futures (si nécessaire).
-- CREATE INDEX IF NOT EXISTS point_de_vente_coords_idx ON point_de_vente (latitude, longitude);
