// Création CIBLÉE du vendeur de test (aucun compte existant supprimé).
// - sign-up via l'API Better Auth (rôle vendor)
// - accès promo ajouté (additif) pour débloquer le dashboard
// - credentials écrites dans un fichier hors dépôt
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { neon } = require("@neondatabase/serverless");

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.AUDIT_BASE || "http://localhost:3000";
const OUT = "C:\\Users\\Solomon\\AppData\\Local\\Temp\\opencode\\test-vendeur-creds.json";

const env = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
const m = env.match(/^DATABASE_URL=(.*)$/m);
if (!m) throw new Error("DATABASE_URL absent");
const sql = neon(m[1].trim().replace(/^["']|["']$/g, ""));

async function db(query, params = []) {
  const r = await sql.query(query, params);
  return Array.isArray(r) ? r : r.rows || [];
}

const EMAIL = "test-vendeur@example.com";
const PASSWORD = crypto.randomBytes(18).toString("base64url");

// 0. Nettoyage ciblé : uniquement MA ligne de test (créée par ce script),
//    jamais les comptes existants du dépôt.
const mine = await db(`select id from "user" where email = $1`, [EMAIL]);
if (mine.length > 0) {
  await db(`delete from "user" where email = $1`, [EMAIL]);
  console.log("Ligne de test précédente (test-vendeur) supprimée — aucun autre compte touché.");
}

// 1. Compte créé via l'API Better Auth (rôle vendor).
let rows = await db(`select id, email, role from "user" where email = $1`, [EMAIL]);
if (rows.length === 0) {
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({
      name: "Test Vendeur",
      email: EMAIL,
      password: PASSWORD,
      phoneNumber: "+237690000001",
      role: "vendor",
    }),
  });
  const body = await res.json().catch(() => null);
  if (res.status !== 200) {
    console.error(`ECHEC sign-up: ${res.status} ${JSON.stringify(body)}`);
    process.exit(1);
  }
  console.log("Compte vendeur créé via API.");
  rows = await db(`select id, email, role from "user" where email = $1`, [EMAIL]);
} else {
  console.log("Compte vendeur déjà présent, réutilisé (aucune suppression).");
}
const vendorId = rows[0].id;
console.log(`vendorId=${vendorId} role=${rows[0].role}`);

// 1b. Le corps HTTP Better Auth ne porte pas le rôle : on force vendor ciblé.
if (rows[0].role !== "vendor") {
  await db(`update "user" set role = 'vendor' where id = $1`, [vendorId]);
  console.log("Rôle promu en 'vendor' (ciblé, un seul compte).");
}

// 1c. Compte de test : email vérifié (aucun envoi d'email en local).
await db(`update "user" set email_verified = true where id = $1`, [vendorId]);
console.log("email_verified = true (compte de test).");

// 2. Accès promo actif (additif, ligne de test dédiée).
const existingPromo = await db(
  `select id from vendor_promo_access where vendor_id = $1 limit 1`,
  [vendorId],
).catch(() => []);
if (existingPromo.length === 0) {
  const promoId = crypto.randomUUID();
  await db(
    `insert into vendor_promo_access (id, vendor_id, granted_by, status, period_start, period_end, duration_days, created_at, updated_at)
     values ($1, $2, $2, 'active', now(), now() + interval '30 days', 30, now(), now())`,
    [promoId, vendorId],
  );
  console.log("Accès promo actif ajouté (30 jours).");
} else {
  await db(
    `update vendor_promo_access set status = 'active', period_start = now(), period_end = now() + interval '30 days' where id = $1`,
    [existingPromo[0].id],
  );
  console.log("Accès promo existant réactivé (30 jours).");
}

// 3. Connexion test.
const si = await fetch(`${BASE}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: BASE },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
const siBody = await si.json().catch(() => null);
if (si.status !== 200) {
  // Le compte existait déjà : le mot de passe généré ne correspond pas.
  console.log(`sign-in ${si.status} — compte préexistant, mot de passe inconnu.`);
  console.log("→ Il faudra réinitialiser le mot de passe de ce compte.");
  process.exit(2);
}
console.log(`sign-in OK, rôle=${siBody?.user?.role}`);

fs.writeFileSync(OUT, JSON.stringify({ email: EMAIL, password: PASSWORD }, null, 2));
console.log(`Credentials écrits: ${OUT}`);
