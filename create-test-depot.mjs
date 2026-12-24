// Création CIBLÉE d'un dépôt de test pour test-vendeur@example.com (via l'API).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { neon } = require("@neondatabase/serverless");

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.AUDIT_BASE || "http://localhost:3000";
const CREDS = "C:\\Users\\Solomon\\AppData\\Local\\Temp\\opencode\\test-vendeur-creds.json";

const env = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
const m = env.match(/^DATABASE_URL=(.*)$/m);
const sql = neon(m[1].trim().replace(/^["']|["']$/g, ""));
async function db(q, p = []) {
  const r = await sql.query(q, p);
  return Array.isArray(r) ? r : r.rows || [];
}

const { email, password } = JSON.parse(fs.readFileSync(CREDS, "utf8"));

const si = await fetch(`${BASE}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: BASE },
  body: JSON.stringify({ email, password }),
});
if (si.status !== 200) {
  console.error(`sign-in ${si.status}: ${JSON.stringify(await si.json())}`);
  process.exit(1);
}
const cookie = (si.headers.getSetCookie?.() ?? [])
  .map((c) => c.split(";")[0])
  .join("; ");
console.log("sign-in OK");

const users = await db(`select id from "user" where email = $1`, [email]);
const vendorId = users[0].id;

const existing = await db(
  `select id, name from point_de_vente where vendor_id = $1`,
  [vendorId],
);
if (existing.length > 0) {
  console.log(`Dépôt déjà présent: ${existing[0].name} (${existing[0].id})`);
  process.exit(0);
}

const res = await fetch(`${BASE}/api/depot/create`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Origin: BASE,
    Cookie: cookie,
  },
  body: JSON.stringify({
    name: "Dépôt Test Services",
    district: "Douala",
    address: "Rue test 1, Douala",
    phone: "+237690000001",
    brands: ["Bocom", "Camgaz", "Total"],
    formats: ["6 kg", "12,5 kg"],
    deliveryEnabled: false,
    deliveryFee: "0",
    exchangeEnabled: true,
    exchangeFee: "1500",
    exchangeBrands: ["Bocom", "Camgaz"],
    exchangeFormats: ["6 kg", "12,5 kg"],
    gasSaleEnabled: true,
    gasSaleFee: "12000",
    gasSaleBrands: ["Bocom", "Camgaz"],
    gasSaleFormats: ["6 kg", "12,5 kg"],
    consigneEnabled: true,
    consigneFee: "1500",
    consigneBrands: ["Bocom"],
    consigneFormats: ["6 kg"],
    consigneTarifs: [],
    gasSaleTarifs: [],
  }),
});
const body = await res.json().catch(() => null);
console.log(`create ${res.status}:`, JSON.stringify(body)?.slice(0, 500));
if (res.status >= 400) process.exit(1);
