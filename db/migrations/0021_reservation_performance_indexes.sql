-- Migration 0021: Index de performance pour les requêtes de réservation
--
-- Ajoute des index composites pour accélérer les requêtes les plus fréquentes
-- du dashboard vendeur et du dashboard client.
--
-- Ces index ne modifient aucune donnée existante, ils accélèrent seulement
-- les lectures (SELECT) sur les colonnes fréquemment filtrées et triées.

-- Index composite pour les requêtes vendeur : filtrer par vendorId + trier par reservedAt DESC
CREATE INDEX IF NOT EXISTS reservation_vendor_id_reserved_at_idx
  ON reservation (vendor_id, reserved_at DESC);

-- Index composite pour les requêtes client : filtrer par userId + trier par reservedAt DESC
CREATE INDEX IF NOT EXISTS reservation_user_id_reserved_at_idx
  ON reservation (user_id, reserved_at DESC);

-- Index composite pour les requêtes vendeur par point de vente + statut
CREATE INDEX IF NOT EXISTS reservation_point_id_status_idx
  ON reservation (point_id, status);

-- Index composite pour les requêtes de disponibilités par point + statut
CREATE INDEX IF NOT EXISTS disponibilite_point_id_status_idx
  ON disponibilite (point_id, status);

-- Index composite pour les requêtes de disponibilités par vendeur + statut
CREATE INDEX IF NOT EXISTS disponibilite_vendor_id_status_idx
  ON disponibilite (vendor_id, status);
