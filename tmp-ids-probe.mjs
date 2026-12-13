/* Lecture seule : quelques IDs réels pour l'audit (page détail). */
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";

const env = fs.readFileSync(".env", "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)[1].trim().replace(/^["']|["']$/g, "");
const sql = neon(url);
const rows = (r) => (Array.isArray(r) ? r : r.rows || []);

try {
  const points = rows(
    await sql.query(`select id, name from point_de_vente order by created_at desc limit 3`)
  );
  console.log("points:", JSON.stringify(points.map((p) => ({ id: p.id, name: p.name }))));
  const disp = rows(
    await sql.query(`select id from disponibilite order by created_at desc limit 3`)
  );
  console.log("disponibilites:", JSON.stringify(disp.map((d) => d.id)));

  const vendorDisp = rows(
    await sql.query(
      `select d.id, p.name as point
         from disponibilite d
         join point_de_vente p on p.id = d.point_id
         join "user" u on u.id = p.vendor_id
        where u.email in ('kanountchoffohenok@gmail.com','petchcrea@gmail.com')
        order by d.created_at desc limit 3`
    )
  );
  console.log("vendor-disp:", JSON.stringify(vendorDisp));
  const vendorPoints = rows(
    await sql.query(
      `select p.id, p.name from point_de_vente p
         join "user" u on u.id = p.vendor_id
        where u.email in ('kanountchoffohenok@gmail.com','petchcrea@gmail.com')
        order by p.created_at desc limit 3`
    )
  );
  console.log("vendor-points:", JSON.stringify(vendorPoints));
  const tables = rows(
    await sql.query(
      `select table_name from information_schema.tables where table_schema='public' order by table_name`
    )
  );
  console.log("tables:", tables.map((t) => t.table_name).join(", "));
} catch (e) {
  console.error("ERR", e.message);
}
