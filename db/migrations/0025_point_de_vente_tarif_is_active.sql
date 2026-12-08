-- Migration 0025: Ajout de la colonne isActive sur point_de_vente_tarif
--
-- Ajoute une colonne de visibilité (is_active) pour permettre au vendeur
-- de masquer temporairement un tarif sans le supprimer définitivement.
-- Les tarifs existants restent actifs par défaut.
--
-- Non destructif : ajoute uniquement une colonne, ne modifie aucune
-- donnée existante.

ALTER TABLE point_de_vente_tarif
  ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true NOT NULL;

CREATE INDEX IF NOT EXISTS point_de_vente_tarif_is_active_idx
  ON point_de_vente_tarif (is_active);
