import { readFileSync } from "node:fs"
import { neon } from "@neondatabase/serverless"

const envContent = readFileSync(new URL("./.env", import.meta.url), "utf8")
const match = envContent.match(/^DATABASE_URL=(.*)$/m)
if (!match) throw new Error("DATABASE_URL introuvable dans .env")
const url = new URL(match[1].trim().replace(/^["']|["']$/g, ""))
url.searchParams.delete("channel_binding")
url.searchParams.set("sslmode", "require")
url.searchParams.set("uselibpqcompat", "true")
const sql = neon(url.toString())

const columns = await sql`
  SELECT table_name, column_name, data_type, is_nullable
  FROM information_schema.columns
  WHERE table_name IN ('avis', 'reservation', 'point_de_vente_rating')
  ORDER BY table_name, ordinal_position
`
const grouped = {}
for (const row of columns) {
  ;(grouped[row.table_name] ??= []).push(`${row.column_name}:${row.data_type}${row.is_nullable === "NO" ? " NOT NULL" : ""}`)
}
for (const [table, cols] of Object.entries(grouped)) {
  console.log(`TABLE ${table}: ${cols.join(", ")}`)
}

const constraints = await sql`
  SELECT conname FROM pg_constraint
  WHERE conrelid = 'avis'::regclass
  ORDER BY conname
`
console.log(`AVIS constraints: ${constraints.map((r) => r.conname).join(", ")}`)

const indexes = await sql`
  SELECT indexname FROM pg_indexes WHERE tablename = 'avis' ORDER BY indexname
`
console.log(`AVIS indexes: ${indexes.map((r) => r.indexname).join(", ")}`)
