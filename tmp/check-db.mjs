import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);
const tables = await sql.query(
  "select table_name from information_schema.tables where table_schema='public' and (table_name like 'ad_%' or table_name like 'publicite%') order by table_name"
);
console.log('tables', tables.map((r) => r.table_name));
for (const t of ['ad_slot', 'ad_campaign', 'ad_campaign_slot', 'publicite', 'publicite_event']) {
  try {
    const cols = await sql.query(
      "select column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema='public' and table_name=$1 order by ordinal_position",
      [t]
    );
    const count = await sql.query(`select count(*)::int as n from ${t}`);
    console.log(t, cols.map((c) => `${c.column_name}:${c.data_type}${c.is_nullable === 'NO' ? '!' : ''}`).join(', '), 'rows=' + count[0].n);
  } catch (e) {
    console.log(t, 'MISSING', e.message);
  }
}
const fks = await sql.query(
  "select conname, conrelid::regclass::text as tbl, pg_get_constraintdef(oid) as def from pg_constraint where conrelid in ('publicite_event'::regclass) and contype='f'"
).catch((e) => [{ error: e.message }]);
console.log('fks', fks);
