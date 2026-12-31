-- Ajout du champ de vérification manuelle aux réservations
-- Une réservation créée n'est pas automatiquement vérifiée.
-- Le vendeur doit vérifier manuellement le code pour passer le ticket
-- de "Réservations en attente" à "Réservations vérifiées".

ALTER TABLE reservation
  ADD COLUMN is_verified BOOLEAN DEFAULT FALSE NOT NULL,
  ADD COLUMN verified_at TIMESTAMP,
  ADD COLUMN verified_by TEXT REFERENCES "user"(id) ON DELETE SET NULL;

-- Index pour le filtrage rapide des réservations non vérifiées d'un vendeur
CREATE INDEX IF NOT EXISTS reservation_is_verified_vendor_idx
  ON reservation (vendor_id, is_verified);

-- Index pour le filtrage rapide des réservations vérifiées d'un vendeur
CREATE INDEX IF NOT EXISTS reservation_verified_idx
  ON reservation (vendor_id, is_verified, verified_at);
