-- Migration 0023: Index partiel sur disponibilite pour les recherches par marque/format
--
-- Accélère les requêtes de recherche qui filtrent par brand + format sur les
-- disponibilités actives (status = 'disponible').
--
-- Cet index est partiel : il n'indexe que les lignes disponibles, ce qui le
-- rend plus petit et plus rapide qu'un index complet sur (brand, format).
--
-- Non destructif : ajoute uniquement un index, ne modifie aucune donnée.

CREATE INDEX IF NOT EXISTS disponibilite_brand_format_available_idx
  ON disponibilite (brand, format)
  WHERE status = 'disponible';
