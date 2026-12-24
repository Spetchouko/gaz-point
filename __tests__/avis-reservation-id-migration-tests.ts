import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

/**
 * Régression : suppression d'un point de vente en 500
 * « column avis.reservation_id does not exist » (Neon 42703).
 *
 * Cause : le commit « notation venteur » (36689e7) a ajouté
 * `avis.reservationId` (+ index) à db/schema.ts sans aucun fichier de
 * migration. Le schéma Drizzle déclarait donc une colonne absente de la
 * base, et toute requête la joignant (DELETE /api/depot/[id],
 * DELETE admin points-de-vente, POST /api/rating/create) échouait.
 *
 * Ce test épingle la migration additive 0027 qui réaligne la base sur
 * le schéma, de façon idempotente et sans destruction de données.
 */

let pass = 0
const failures: string[] = []

function expectEq(name: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name} — got ${String(actual)} / want ${String(expected)}`)
  }
}

function expectTrue(name: string, value: boolean) {
  expectEq(name, value, true)
}

function readProjectFile(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8")
}

const MIGRATION_PATH = "drizzle/0027_avis_reservation_id.sql"
const migrationExists = existsSync(path.join(process.cwd(), MIGRATION_PATH))
const migration = migrationExists ? readProjectFile(MIGRATION_PATH) : ""
const schema = readProjectFile("db/schema.ts")

console.log("\n1. Le schéma déclare la colonne (source de vérité applicative)")

expectTrue(
  "schéma : avis.reservationId -> reservation_id",
  schema.includes('reservationId: text("reservation_id")'),
)
expectTrue(
  "schéma : index avis_reservation_id_idx déclaré",
  schema.includes('index("avis_reservation_id_idx")'),
)
expectTrue(
  "schéma : index unique avis_vendor_reservation_unique_idx déclaré",
  schema.includes('uniqueIndex("avis_vendor_reservation_unique_idx")'),
)

console.log("\n2. La migration manquante existe et réaligne la base sur le schéma")

expectTrue("migration 0027 présente", migrationExists)
expectTrue(
  "migration : colonne ajoutée de façon idempotente",
  migration.includes('ALTER TABLE "avis" ADD COLUMN IF NOT EXISTS "reservation_id" text'),
)
expectTrue(
  "migration : clé étrangère vers reservation avec cascade",
  migration.includes('"avis_reservation_id_reservation_id_fkey"') &&
    migration.includes('FOREIGN KEY ("reservation_id") REFERENCES "reservation" ("id") ON DELETE CASCADE'),
)
expectTrue(
  "migration : clé étrangère gardée (rejouable sans erreur)",
  migration.includes("pg_constraint"),
)
expectTrue(
  "migration : index simple créé",
  migration.includes('CREATE INDEX IF NOT EXISTS "avis_reservation_id_idx" ON "avis" ("reservation_id")'),
)
expectTrue(
  "migration : index unique (vendeur, réservation) créé",
  migration.includes(
    'CREATE UNIQUE INDEX IF NOT EXISTS "avis_vendor_reservation_unique_idx" ON "avis" ("user_id", "reservation_id")',
  ),
)
expectTrue(
  "migration : ancien unique un avis par utilisateur retiré (remplacé par le schéma)",
  migration.includes('DROP INDEX IF EXISTS "avis_user_id_unique_idx"'),
)

console.log("\n3. Migration purement additive : aucune donnée supprimée")

expectTrue("aucun DROP TABLE", !/DROP\s+TABLE/i.test(migration))
expectTrue("aucun DROP COLUMN", !/DROP\s+COLUMN/i.test(migration))
expectTrue("aucun TRUNCATE", !/TRUNCATE/i.test(migration))
expectTrue("aucun DELETE de données", !/DELETE\s+FROM/i.test(migration))

console.log("\n4. Les consommateurs de la colonne restent en place")

const depotRoute = readProjectFile("app/api/depot/[id]/route.ts")
const adminRoute = readProjectFile("app/api/admin/points-de-vente/[id]/route.ts")
const ratingRoute = readProjectFile("app/api/rating/create/route.ts")

expectTrue(
  "DELETE dépôt vendeur : comptage des avis via jointure réservation",
  depotRoute.includes("innerJoin(reservation, eq(avis.reservationId, reservation.id))"),
)
expectTrue(
  "DELETE dépôt admin : comptage des avis via jointure réservation",
  adminRoute.includes("innerJoin(reservation, eq(avis.reservationId, reservation.id))"),
)
expectTrue(
  "notation vendeur : unicité vérifiée par (vendeur, réservation)",
  ratingRoute.includes("eq(avis.reservationId, reservationId)"),
)

console.log(`\n${pass} pass, ${failures.length} fail`)
if (failures.length > 0) {
  console.log(`Échecs : ${failures.join(" ; ")}`)
  process.exit(1)
}
