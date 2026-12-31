# Vérification des migrations de la base de données

## Migration 0010 - Réservation table

**Fichier** : `drizzle/0010_reservation.sql`

**Contenu** :
```sql
CREATE TABLE IF NOT EXISTS "reservation" (
    "id" TEXT PRIMARY KEY,
    "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
    "client_name" TEXT NOT NULL,
    "client_phone" TEXT,
    "vendor_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
    "point_id" TEXT NOT NULL REFERENCES "point_de_vente"("id") ON DELETE CASCADE,
    "disponibilite_id" TEXT REFERENCES "disponibilite"("id") ON DELETE SET NULL,
    "brand" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "reservation_code" TEXT TEXT NOT NULL UNIQUE,
    "amount" INTEGER NOT NULL DEFAULT 1000,
    "amount_type" TEXT TEXT NOT NULL DEFAULT 'reservation',
    "status" TEXT TEXT NOT NULL DEFAULT 'confirmed',
    "reserved_at" TIMESTAMP TEXT NOT NULL DEFAULT NOW(),
    "collected_at" TIMESTAMP,
    "cancelled_at" TIMESTAMP,
    "expires_at" TIMESTAMP,
    "created_at" TIMESTAMP TEXT NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMP TEXT NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "reservation_user_id_idx" ON "reservation"("user_id");
CREATE INDEX IF NOT EXISTS "reservation_vendor_id_idx" ON "reservation"("vendor_id");
CREATE INDEX IF NOT EXISTS "reservation_point_id_idx" ON "reservation"("point_id");
CREATE INDEX IF NOT EXISTS "reservation_code_idx" ON "reservation"("reservation_code");
CREATE INDEX IF NOT EXISTS "reservation_status_idx" ON "reservation"("status");
CREATE INDEX IF NOT EXISTS "reservation_reserved_at_idx" ON "reservation"("reserved_at");

-- Add reserved_quantity column to disponibilite to track reserved vs available stock
ALTER TABLE "disponibilite" ADD COLUMN IF NOT EXISTS "reserved_quantity" INTEGER NOT NULL DEFAULT 0;
```

**❌ Problème** : La colonne `is_verified` n'est PAS présente dans cette migration !

## Migration 0032 - Colonne client_hidden_at (créée plus tôt)

**Fichier** : `drizzle/0032_add_client_hidden_to_reservation.sql`

**Contenu** :
```sql
ALTER TABLE "reservation"
ADD COLUMN IF NOT EXISTS "client_hidden_at" TIMESTAMP;

COMMENT ON COLUMN "reservation"."client_hidden_at" IS
'Timestamp when the client hid this reservation from their personal dashboard. '
'Null means the reservation is still visible to the client. '
'This is a soft/hide marker, not a deletion.';
```

## État actuel du schéma TypeScript (`db/schema.ts`)

```typescript
export const reservation = pgTable(
  "reservation",
  {
    ...
    isVerified: boolean("is_verified").default(false).notNull(),  // ⚠️ Référence au champ
    ...
  },
  (table) => [
    ...
    index("reservation_client_hidden_at_idx").on(table.clientHiddenAt),
  ]
)
```

**⚠️ Situation** : Le champ `isVerified` est défini dans le schéma TypeScript, mais la colonne n'existe peut-être pas dans la base de données si la migration 0010 a été appliquée telle quelle.

## Problème racine identifié

**La colonne `is_verified` n'existe pas dans la migration 0010**, mais le code TypeScript et les API y font référence. Cela peut causer :

1. Des erreurs au runtime si Drizzle essaie d'accéder à une colonne qui n'existe pas
2. Un comportement inattendu selon la façon dont l'ORM gère les colonnes manquantes
3. Les nouvelles réservations pourraient ne pas avoir le champ correctement défini

## Solutions proposées

### Option A : Créer une nouvelle migration pour ajouter la colonne `is_verified`

```sql
-- Fichier: drizzle/0033_add_is_verified_to_reservation.sql
ALTER TABLE "reservation"
ADD COLUMN IF NOT EXISTS "is_verified" boolean DEFAULT false NOT NULL;

COMMENT ON COLUMN "reservation"."is_verified" IS
'Indique si le code de réservation a été vérifié par le vendeur.';
```

### Option Vérifier l'état actuel

Avant de créer une nouvelle migration, il faudrait vérifier si la colonne existe déjà dans la base de données Neon.

### Option Vérifier si le code fonctionne malgré le champ manquant

Selon Drizzle-ORM, si une colonne est définie dans le schéma mais pas en base de données, cela peut provoquer des erreurs selon le driver et la configuration.

---

## Plan d'action

1. **Vérifier** si la colonne `is_verified` existe dans la base de données
2. **Si non existante**, créer la migration 0033 pour l'ajouter
3. **Mettre à jour** la migration 0010 ou ajouter une note sur la nécessité d'ajouter ce champ
4. **S'assurer** que toutes les API respectent le pattern :
   - Création avec `is_verified: false`
   - Vérification ne peut se faire que une fois
   - Section "non vérifiée" filtre `isVerified = false`
   - Section "vérifiée" filtre `isVerified = true`
5. **Tester** le comportement complet des réservations
