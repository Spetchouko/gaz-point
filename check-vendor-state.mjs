// Lecture seule : état du compte vendeur de test + dépôts + accès.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { neon } = require("@neondatabase/serverless");

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const env = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
const m = env.match(/^DATABASE_URL=(.*)$/m);
if (!m) {
  console.error("DATABASE_URL absent de .env");
  process.exit(1);
}
const sql = neon(m[1].trim().replace(/^["']|["']$/g, ""));

async function db(query, params = []) {
  const r = await sql.query(query, params);
  return Array.isArray(r) ? r : r.rows || [];
}

const VENDOR = "test-vendeur@example.com";

const users = await db(`select * from "user" where email = $1`, [VENDOR]);
console.log("vendor user:", JSON.stringify(users, null, 2));

if (users.length > 0) {
  const uid = users[0].id;
  const subs = await db(`select * from vendor_subscription where vendor_id = $1 or "vendorId" = $1`, [uid]).catch(async () => db(`select * from vendor_subscription`));
  const promos = await db(`select * from vendor_promo_access`).catch(() => []);
  const points = await db(`select * from point_de_vente`).catch(() => []);
  const tarifs = await db(`select * from point_de_vente_tarif`).catch(() => []);
  console.log("subscriptions:", JSON.stringify(subs));
  console.log("promos:", JSON.stringify(promos));
  console.log("points:", JSON.stringify(points, null, 2));
  console.log("tarifs:", JSON.stringify(tarifs, null, 2));
}

const counts = await db(`select
  (select count(*)::int from "user") as users,
  (select count(*)::int from point_de_vente) as points,
  (select count(*)::int from reservation) as reservations,
  (select count(*)::int from point_de_vente_tarif) as tarifs`);
console.log("counts:", JSON.stringify(counts));
