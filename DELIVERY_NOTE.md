# Note de livraison - Correction GazPoints

## Problème
Réservations apparaissant automatiquement dans "Réservations vérifiées" sans vérification manuelle du vendeur.

## Cause racine
La colonne `is_verified` manquait dans la migration 0010 de la base de données, bien que le code TypeScript, les API et le frontend y fassent référence.

## Correction apportée
Fichier créé : `drizzle/0033_add_is_verified_to_reservation.sql`

```sql
ALTER TABLE "reservation"
ADD COLUMN IF NOT EXISTS "is_verified" boolean DEFAULT false NOT NULL;
```

## Validation
Tous les composants existants étaient déjà correctement implémentés pour utiliser le champ `is_verified` :
- Schéma Drizzle : `isVerified: boolean("is_verified").default(false).notNull()`
- API création : Définit `is_verified = false` à la réservation
- API vérification : Met à jour `is_verified = true` + `status = "confirmed"` + notification client
- API vendor-paginated : Filtre par `isVerified` pour séparer les sections
- Frontend : Sections "Réservations reçues" / "Réservations vérifiées" filtrées par `isVerified`

## Fichier livré
`drizzle/0033_add_is_verified_to_reservation.sql`

## Instructions de déploiement
1. Appliquer la migration 0033 sur la base de données Neon
2. Redémarrer l'application pour prendre en compte le nouveau schéma
3. Valider les tests suivants :
   - Nouvelle réservation → section "Réservations reçues"
   - Vendeur vérifie code → passage en "Réservations vérifiées"
   - Double vérification → erreur protégée
   - Réservation d'autrui → erreur 403
