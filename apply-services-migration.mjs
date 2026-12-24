/**
 * Applique la migration 0026 (« Mes services » vendeur) sur Neon :
 * description de livraison, catalogue gas_format seedé, marques officielles
 * seedées dans brand, clés normalisées des tarifs.
 *
 * Conforme à la convention du dépôt : on applique le fichier SQL déjà rédigé
 * dans db/migrations/ (mode « psql »), jamais un drizzle-kit push sur une
 * base non locale. La migration est idempotente et ne modifie aucune donnée
 * métier existante (hors résorption d'éventuels doublons normalisés de
 * tarifs, impossibles via l'API).
 *
 * Usage : node apply-services-migration.mjs [--dry-run]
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

const FILE = "db/migrations/0026_vendor_services_catalog.sql"

function statementsOf(rawSql) {
  const withoutComments = rawSql.replace(/--[^\n]*/g, "")
  return withoutComments
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
}

if (!DRY_RUN) {
  // Lecture seule préalable : doublons normalisés actuels sur les tarifs.
  const dupCheck = await sql`
    select count(*)::int as duplicates
    from (
      select point_de_vente_id, service_type,
             lower(regexp_replace(btrim(brand), '\\s+', ' ', 'g')) as bk,
             lower(regexp_replace(btrim(format), '\\s+', ' ', 'g')) as fk,
             count(*) as n
      from point_de_vente_tarif
      group by 1, 2, 3, 4
      having count(*) > 1
    ) grouped`
  console.log("Doublons normalisés de tarifs avant migration :", dupCheck[0]?.duplicates ?? 0)
}

const raw = readFileSync(path.join(ROOT, FILE), "utf8")
const statements = statementsOf(raw)
console.log(`\n${FILE} — ${statements.length} instruction(s)`)

for (const statement of statements) {
  const oneLine = statement.replace(/\s+/g, " ").slice(0, 120)
  if (DRY_RUN) {
    console.log(`  [dry-run] ${oneLine}`)
    continue
  }
  await sql.query(statement, [])
  console.log(`  OK  ${oneLine}`)
}

if (!DRY_RUN) {
  const deliveryColumn = await sql`
    select column_name from information_schema.columns
    where table_name = 'point_de_vente' and column_name = 'delivery_description'`
  const tarifColumns = await sql`
    select column_name from information_schema.columns
    where table_name = 'point_de_vente_tarif'
      and column_name in ('brand_key', 'format_key') order by column_name`
  const formats = await sql`select count(*)::int as n from gas_format`
  const brands = await sql`
    select count(*)::int as n from brand
    where name_key in ('tradex gaz','sctm gaz','totalenergies','bocom','green oil',
                       'afrigaz','neptune gaz','ola gaz','mrs','pleingaz')`
  const keyIndex = await sql`
    select indexname from pg_indexes
    where tablename = 'point_de_vente_tarif'
      and indexname = 'point_de_vente_tarif_key_unique_idx'`
  console.log("\nVérification :")
  console.log("  delivery_description présente :", deliveryColumn.length > 0)
  console.log("  colonnes clés tarifs :", tarifColumns.map((c) => c.column_name).join(", "))
  console.log("  grammages seedés :", formats[0]?.n ?? 0)
  console.log("  marques officielles présentes :", brands[0]?.n ?? 0)
  console.log("  index unique normalisé :", keyIndex.length > 0)
}
