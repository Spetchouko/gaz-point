/**
 * Utilitaires pour les tarifs de services par marque et grammage.
 *
 * Les tarifs sont stockés dans la table `point_de_vente_tarif` (migrations
 * 0024 et 0025). Cette couche est écrite avec le client Neon HTTP brut plutôt
 * que Drizzle pour deux raisons :
 *
 *  1. `drizzle-orm/neon-http` ne supporte pas `db.transaction()`, alors que le
 *     client Neon expose `sql.transaction([...])` : une transaction non
 *     interactive unique, tout ou rien. Toute la synchronisation d'un service
 *     est ainsi atomique — un échec ne laisse jamais de tarif à moitié écrit.
 *  2. Les requêtes sont parameterized (jamais d'interpolation de chaîne) :
 *     aucune injection possible via la marque ou le grammage saisi.
 *
 * Aucune fonction de ce module ne supprime de ligne. Une proposition retirée
 * de la liste est masquée (`is_active = false`) pour préserver l'historique
 * des réservations et permettre une réactivation sans ressaisie.
 */

import { randomUUID } from "node:crypto"
import type { NeonQueryPromise } from "@neondatabase/serverless"
import { getNeonSql } from "@/db"
// Clé d'unicité partagée avec le formulaire vendeur (module pur) : la source
// unique de vérité vit dans vendor-tarif-form afin que le bundle client n'ait
// jamais à importer ce module (node:crypto, driver Neon).
import { depotTarifKey } from "@/lib/vendor-tarif-form"

export { depotTarifKey }

export type DepotTarifInput = {
  /** Identifiant DB si la proposition est déjà enregistrée. */
  id?: string
  brand: string
  format: string
  price: number // FCFA
  /**
   * Visibilité côté client.
   * `undefined` = ne pas changer l'état existant (le formulaire d'édition du
   * point de vente n'envoie pas ce champ : il ne doit pas réactiver par
   * accident un tarif que le vendeur a masqué).
   */
  isActive?: boolean
}

export type DepotServiceType = "consigne" | "gas_sale"

/** Ligne existante telle que lue en base. */
export type ExistingTarifRow = {
  id: string
  brand: string
  format: string
  price: number
  isActive: boolean
}

export type DepotTarifSyncPlan = {
  updates: Array<{ id: string } & DepotTarifInput>
  inserts: Array<{ id: string } & DepotTarifInput>
  /** Tarifs existants absents de la liste soumise : masqués, jamais supprimés. */
  hides: string[]
}

export type DepotTarifSyncStats = {
  created: number
  updated: number
  hidden: number
  unchanged: number
}

/**
 * Valide un tarif (marque, grammage, prix) saisi par le vendeur.
 * Retourne null si le tarif est incomplet ou invalide.
 */
export function parseDepotTarif(value: unknown): DepotTarifInput | null {
  if (value === null || value === undefined || typeof value !== "object") {
    return null
  }
  const obj = value as Record<string, unknown>
  const id = typeof obj.id === "string" && obj.id.length > 0 && obj.id.length <= 64
    ? obj.id
    : undefined
  const brand = String(obj.brand ?? "").trim().replace(/\s+/g, " ").slice(0, 50)
  const format = String(obj.format ?? "").trim().replace(/\s+/g, " ").slice(0, 30)
  const numeric =
    typeof obj.price === "number" ? obj.price : Number(obj.price)
  const price = Number.isInteger(numeric) && numeric >= 0 && numeric <= 10_000_000
    ? numeric
    : null
  // Absent => on laisse l'état existant inchangé (voir DepotTarifInput.isActive).
  const isActive = typeof obj.isActive === "boolean" ? obj.isActive : undefined
  if (!brand || !format || price === null) return null
  return id ? { id, brand, format, price, isActive } : { brand, format, price, isActive }
}

/**
 * Parse, valide et déduplique une liste de tarifs.
 * Élimine les doublons marque + grammage (insensible à la casse).
 */
export function parseDepotTarifs(value: unknown): DepotTarifInput[] {
  if (!Array.isArray(value)) return []
  const result: DepotTarifInput[] = []
  const seen = new Set<string>()
  for (const item of value) {
    const parsed = parseDepotTarif(item)
    if (!parsed) continue
    const key = depotTarifKey(parsed.brand, parsed.format)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(parsed)
  }
  return result
}

/**
 * Contrôle strict d'une liste reçue du navigateur.
 *
 * `parseDepotTarifs` ignore silencieusement les entrées invalides, ce qui
 * masquerait les tarifs correspondants à la sauvegarde. Ce contrôle renvoie
 * donc une erreur explicite : mieux vaut refuser la requête que de perdre la
 * visibilité de propositions pour un payload malformé.
 */
export function validateDepotTarifs(
  value: unknown,
  label: string,
): { ok: true; tarifs: DepotTarifInput[] } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, tarifs: [] }
  if (!Array.isArray(value)) {
    return { ok: false, error: `La liste des tarifs ${label} est invalide.` }
  }
  const parsed: DepotTarifInput[] = []
  for (const item of value) {
    const tarif = parseDepotTarif(item)
    if (tarif === null) {
      return {
        ok: false,
        error: `Une proposition ${label} est incomplète ou invalide (marque, grammage et prix requis).`,
      }
    }
    parsed.push(tarif)
  }
  // Un doublon (même marque + grammage, casse/espaces ignorés) est refusé
  // explicitement plutôt que supprimé silencieusement : le vendeur doit
  // voir quel tarif corriger avant l'enregistrement.
  const seen = new Set<string>()
  for (const tarif of parsed) {
    const key = depotTarifKey(tarif.brand, tarif.format)
    if (seen.has(key)) {
      return {
        ok: false,
        error: `Une proposition ${label} est en double (même marque et même grammage).`,
      }
    }
    seen.add(key)
  }
  return { ok: true, tarifs: parsed }
}

/**
 * Calcule le plan de synchronisation (fonction pure, testable sans base).
 *
 * Règles :
 *  - une soumission dont l'id correspond à une ligne existante met à jour cette
 *    ligne (même si la marque ou le grammage change) ;
 *  - sinon, une soumission reprenant une marque + grammage existants réutilise
 *    cette ligne : réactiver un tarif masqué ne crée jamais de doublon, l'index
 *    unique (point, service, marque, grammage) l'interdirait ;
 *  - sinon, la proposition est insérée ;
 *  - une ligne existante absente de la liste est masquée, jamais supprimée ;
 *  - `isActive` absent de la soumission conserve l'état existant.
 *
 * Les mises à jour sont placées avant les insertions : une ligne renommée doit
 * libérer sa clé avant qu'une autre proposition ne la reprenne.
 */
export function planDepotTarifSync(
  existing: ExistingTarifRow[],
  tarifs: DepotTarifInput[],
  newId: () => string = randomUUID,
): DepotTarifSyncPlan {
  const byId = new Map(existing.map((row) => [row.id, row] as const))
  const byKey = new Map(
    existing.map((row) => [depotTarifKey(row.brand, row.format), row] as const),
  )

  const claimed = new Set<string>()
  const updates: Array<{ id: string } & DepotTarifInput> = []
  const inserts: Array<{ id: string } & DepotTarifInput> = []

  for (const tarif of tarifs) {
    const byIdentifier = tarif.id ? byId.get(tarif.id) : undefined
    const target = byIdentifier ?? byKey.get(depotTarifKey(tarif.brand, tarif.format))

    if (target && !claimed.has(target.id)) {
      claimed.add(target.id)
      const isActive = tarif.isActive ?? target.isActive
      const changed =
        target.brand !== tarif.brand ||
        target.format !== tarif.format ||
        target.price !== tarif.price ||
        target.isActive !== isActive
      if (changed) {
        updates.push({
          id: target.id,
          brand: tarif.brand,
          format: tarif.format,
          price: tarif.price,
          isActive,
        })
      }
      continue
    }

    const isActive = tarif.isActive ?? true
    inserts.push({
      id: tarif.id ?? newId(),
      brand: tarif.brand,
      format: tarif.format,
      price: tarif.price,
      isActive,
    })
  }

  const hides = existing
    .filter((row) => !claimed.has(row.id) && row.isActive)
    .map((row) => row.id)

  return { updates, inserts, hides }
}

/** Statistiques dérivées d'un plan (utilisées pour les journaux et tests). */
export function statsOfPlan(
  plan: DepotTarifSyncPlan,
  existingCount: number,
): DepotTarifSyncStats {
  return {
    created: plan.inserts.length,
    updated: plan.updates.length,
    hidden: plan.hides.length,
    unchanged: Math.max(0, existingCount - plan.updates.length - plan.hides.length),
  }
}

/**
 * Synchronise les tarifs d'un point de vente pour un type de service donné,
 * de façon atomique (une seule transaction Neon HTTP).
 *
 * En cas d'échec d'une des opérations, la transaction entière est annulée :
 * les tarifs précédemment enregistrés sont intacts. Aucune suppression n'est
 * jamais émise.
 */
export async function syncDepotTarifs(
  pointId: string,
  tarifs: DepotTarifInput[],
  serviceType: DepotServiceType,
  now: Date,
): Promise<DepotTarifSyncStats> {
  const sql = getNeonSql()

  // Lecture des tarifs existants : en cas d'échec (table absente), on remonte
  // l'erreur au lieu de masquer l'état réel et de risquer des insertions
  // en double. Le routeur traduit 42P01 en message « migration requise ».
  const rows = await sql`
    select id, brand, format, price, is_active
    from point_de_vente_tarif
    where point_de_vente_id = ${pointId}
      and service_type = ${serviceType}`

  const existing: ExistingTarifRow[] = rows.map((row) => ({
    id: String(row.id ?? ""),
    brand: String(row.brand ?? ""),
    format: String(row.format ?? ""),
    price: Number(row.price ?? 0),
    isActive: row.is_active !== false,
  }))

  const plan = planDepotTarifSync(existing, tarifs)

  const statements: NeonQueryPromise<false, false>[] = []
  const nowIso = now.toISOString()

  for (const update of plan.updates) {
    const [brandKey, formatKey] = depotTarifKey(update.brand, update.format).split("|")
    statements.push(sql`
      update point_de_vente_tarif
      set brand = ${update.brand},
          format = ${update.format},
          brand_key = ${brandKey},
          format_key = ${formatKey},
          price = ${update.price}::integer,
          is_active = ${update.isActive}::boolean,
          updated_at = ${nowIso}::timestamp
      where id = ${update.id}
        and point_de_vente_id = ${pointId}
        and service_type = ${serviceType}`)
  }

  for (const insert of plan.inserts) {
    const [brandKey, formatKey] = depotTarifKey(insert.brand, insert.format).split("|")
    statements.push(sql`
      insert into point_de_vente_tarif
        (id, point_de_vente_id, service_type, brand, format, brand_key, format_key, price, is_active, created_at, updated_at)
      values
        (${insert.id}, ${pointId}, ${serviceType}, ${insert.brand}, ${insert.format},
         ${brandKey}, ${formatKey},
         ${insert.price}::integer, ${insert.isActive}::boolean,
         ${nowIso}::timestamp, ${nowIso}::timestamp)`)
  }

  for (const hideId of plan.hides) {
    statements.push(sql`
      update point_de_vente_tarif
      set is_active = false, updated_at = ${nowIso}::timestamp
      where id = ${hideId}
        and point_de_vente_id = ${pointId}
        and service_type = ${serviceType}`)
  }

  if (statements.length > 0) {
    // Transaction unique : tout ou rien.
    await sql.transaction(statements)
  }

  const stats = statsOfPlan(plan, existing.length)
  if (stats.created || stats.updated || stats.hidden) {
    console.info(
      `[depot-tarifs] ${serviceType} @${pointId}: +${stats.created} créés, ` +
        `${stats.updated} mis à jour, ${stats.hidden} masqués`,
    )
  }
  return stats
}

/**
 * Bascule l'état actif/masqué d'un tarif existant (réservé aux futurs
 * endpoints de toggle ; ownership vérifié par l'appelant).
 */
export async function toggleDepotTarifActive(
  tarifId: string,
  isActive: boolean,
  now: Date,
): Promise<void> {
  const sql = getNeonSql()
  await sql`
    update point_de_vente_tarif
    set is_active = ${isActive}::boolean, updated_at = ${now.toISOString()}::timestamp
    where id = ${tarifId}`
}
