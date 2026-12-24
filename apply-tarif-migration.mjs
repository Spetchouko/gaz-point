/**
 * Applique les migrations 0024 (table point_de_vente_tarif) et 0025
 * (colonne is_active) sur Neon.
 *
 * Conforme à la convention du dépôt : on applique les fichiers SQL déjà
 * rédigés et relus dans db/migrations/ (mode « psql »), on ne fait jamais
 * un `drizzle-kit push` sur une base non locale.
 *
 * Les deux migrations sont non destructives et idempotentes :
 *   - CREATE TABLE IF NOT EXISTS
 *   - ADD COLUMN IF NOT EXISTS ... DEFAULT true NOT NULL
 *   - CREATE INDEX IF NOT EXISTS
 * Aucune donnée existante n'est modifiée ni supprimée.
 *
 * Usage : node apply-tarif-migration.mjs [--dry-run]
 */
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
const { neon } = require("@neondatabase/serverless")

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const DRY_RUN = process.argv.includes("--dry-run")

const env = readFileSync(path.join(ROOT, ".env"), "utf8")
const dbUrl = env
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l.startsWith("DATABASE_URL="))
  ?.slice("DATABASE_URL=".length)
  .replace(/^["']|["']$/g, "")

if (!dbUrl) {
  console.error("DATABASE_URL introuvable dans .env")
  process.exit(1)
}

const sql = neon(
  dbUrl.replace(/channel_binding=.*/i, "").replace(/sslmode=\w+/i, "sslmode=require"),
)

const FILES = [
  "db/migrations/0024_point_de_vente_tarif.sql",
  "db/migrations/0025_point_de_vente_tarif_is_active.sql",
]

/** Retire les commentaires SQL puis découpe en instructions individuelles. */
function statementsOf(rawSql) {
  const withoutComments = rawSql.replace(/--[^\n]*/g, "")
  return withoutComments
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
}

for (const relative of FILES) {
  const raw = readFileSync(path.join(ROOT, relative), "utf8")
  const statements = statementsOf(raw)
  console.log(`\n${relative} — ${statements.length} instruction(s)`)

  for (const statement of statements) {
    const oneLine = statement.replace(/\s+/g, " ").slice(0, 120)
    if (DRY_RUN) {
      console.log(`  [dry-run] ${oneLine}`)
      continue
    }
    // query() envoie le texte tel quel : le template taggé passerait le
    // texte en paramètre ($1), ce que Postgres refuse pour du DDL.
    await sql.query(statement, [])
    console.log(`  OK  ${oneLine}`)
  }
}

if (!DRY_RUN) {
  const columns = await sql`
    select column_name from information_schema.columns
    where table_name = 'point_de_vente_tarif' order by ordinal_position`
  const tables = await sql`
    select table_name from information_schema.tables
    where table_name = 'point_de_vente_tarif'`
  console.log("\nVérification :")
  console.log("  table présente :", tables.length > 0)
  console.log("  colonnes :", columns.map((c) => c.column_name).join(", "))
}
