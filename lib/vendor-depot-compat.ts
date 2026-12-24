import { sql, count, eq } from "drizzle-orm"
import { db } from "@/db"
import { disponibilite } from "@/db/schema"

/**
 * Compatibilité entre le schéma Drizzle et la base Neon réellement déployée.
 *
 * Le schéma Drizzle déclare des colonnes qui n'ont jamais été migrées dans
 * Neon (`exchange_fee`, `gas_sale_fee`, `gas_sale_brands`, `gas_sale_formats`,
 * `latitude`, `longitude`). Toute requête générée par Drizzle qui les mentionne
 * échoue avec « column ... does not exist », ce qui provoquait soit un écran
 * d'erreur générique, soit des statistiques vendeur à zéro.
 *
 * Le schéma de la base ne doit pas être modifié : on lit donc la table avec
 * `SELECT *` (qui ne nomme aucune colonne) et on filtre les champs en écriture
 * selon les colonnes réellement présentes. La liste est détectée une seule fois
 * et mise en cache ; dès que les colonnes seront migrées, elles seront réutilisées
 * automatiquement sans nouvelle modification de code.
 */

type RawRow = Record<string, unknown>

export type DepotTarif = {
  serviceType: "consigne" | "gas_sale"
  brand: string
  format: string
  price: number // FCFA
  id?: string // Identifiant DB du tarif
  isActive?: boolean // Visible côté client
}

const DEPOT_FIELD_TO_COLUMN: Record<string, string> = {
  id: "id",
  name: "name",
  district: "district",
  address: "address",
  phone: "phone",
  brands: "brands",
  formats: "formats",
  latitude: "latitude",
  longitude: "longitude",
  deliveryEnabled: "delivery_enabled",
  deliveryFee: "delivery_fee",
  deliveryDescription: "delivery_description",
  exchangeEnabled: "exchange_enabled",
  exchangeFee: "exchange_fee",
  exchangeBrands: "exchange_brands",
  exchangeFormats: "exchange_formats",
  gasSaleEnabled: "gas_sale_enabled",
  gasSaleFee: "gas_sale_fee",
  gasSaleBrands: "gas_sale_brands",
  gasSaleFormats: "gas_sale_formats",
  consigneEnabled: "consigne_enabled",
  consigneFee: "consigne_fee",
  consigneBrands: "consigne_brands",
  consigneFormats: "consigne_formats",
  vendorId: "vendor_id",
  isActive: "is_active",
  createdAt: "created_at",
  updatedAt: "updated_at",
}

/** Jeu minimal de colonnes GARANTIES d'exister (table de base uniquement).
 * 
 * Les colonnes des migrations 0017 et 0020 ne sont PAS incluses car elles
 * n'ont pas été appliquées sur toutes les bases Neon. L'introspection
 * dynamique (information_schema) est la source de vérité principale.
 * Ce fallback ne sert qu'en cas d'échec total d'introspection.
 */
const FALLBACK_COLUMNS = new Set([
  "id",
  "name",
  "district",
  "address",
  "phone",
  "brands",
  "formats",
  "vendor_id",
  "is_active",
  "created_at",
  "updated_at",
])

let columnsPromise: Promise<Set<string>> | null = null

function rowsOf(result: unknown): RawRow[] {
  const rows = (result as { rows?: unknown } | null)?.rows
  return Array.isArray(rows) ? (rows as RawRow[]) : []
}

/**
 * Réinitialise le cache d'introspection (utile pour les tests ou si la connexion
 * a été rétablie après un échec initial).
 */
export function resetDepotColumnsCache(): void {
  columnsPromise = null
}

export async function getSupportedDepotColumns(): Promise<Set<string>> {
  // Si une promesse existe, la réutiliser (même si elle a échoué, on ne retente pas
  // automatiquement pour éviter les boucles. resetDepotColumnsCache() permet de forcer
  // une nouvelle tentative si nécessaire).
  if (columnsPromise) {
    return columnsPromise
  }

  // Créer une nouvelle promesse
  columnsPromise = (async () => {
    try {
      const result = await db.execute(
        sql`select column_name from information_schema.columns where table_name = 'point_de_vente'`
      )
      const names = rowsOf(result)
        .map((row) => row.column_name)
        .filter((value): value is string => typeof value === "string")

      if (names.length === 0) throw new Error("aucune colonne retournée par information_schema")
      return new Set(names)
    } catch (error) {
      // Ne pas transformer une panne d'introspection en panne du dashboard :
      // on utilise le jeu de colonnes connu comme sûr et on journalise la cause.
      console.warn(
        "[depot-compat] introspection impossible, utilisation des colonnes minimales:",
        error instanceof Error ? error.message : String(error)
      )
      return new Set(FALLBACK_COLUMNS)
    }
  })()

  return columnsPromise
}

/**
 * Charge les tarifs de services (consignation + vente complète) pour plusieurs
 * points de vente en une seule requête, puis les regroupe par point de vente.
 *
 * Évite les appels répétés à Neon (une seule requête pour tous les dépôts).
 */
export async function getDepotTarifsByPointIds(
  pointIds: string[]
): Promise<Map<string, DepotTarif[]>> {
  const map = new Map<string, DepotTarif[]>()

  if (pointIds.length === 0) return map

  const escapedIds = pointIds
    .map((id) => `'${String(id).replace(/'/g, "''")}'`)
    .join(", ")

  try {
    const result = await db.execute(
      sql.raw(
        `select * from point_de_vente_tarif where point_de_vente_id in (${escapedIds}) order by service_type, brand, format`
      )
    )

    for (const row of rowsOf(result)) {
      const pointId = String(row.point_de_vente_id ?? "")
      const serviceType = String(row.service_type ?? "")
      const brand = String(row.brand ?? "")
      const format = String(row.format ?? "")
      const price = row.price == null ? 0 : asNumber(row.price)

      const tarif: DepotTarif = {
        serviceType: serviceType as DepotTarif["serviceType"],
        brand,
        format,
        price,
        id: String(row.id ?? ""),
        isActive: row.is_active == null ? true : Boolean(row.is_active),
      }
      const existing = map.get(pointId) ?? []
      existing.push(tarif)
      map.set(pointId, existing)
    }
  } catch (error) {
    // La table point_de_vente_tarif n'existe pas encore sur les bases dont la
    // migration 0025 n'a pas été appliquée : on retourne une carte vide plutôt
    // que de faire échouer la lecture des dépôts.
    console.warn(
      "[depot-compat] lecture des tarifs impossible (table point_de_vente_tarif absente ?):",
      error instanceof Error ? error.message : String(error)
    )
  }

  return map
}

/** Retire des valeurs à écrire les champs dont la colonne n'existe pas en base. */
export async function filterSupportedDepotFields<T extends Record<string, unknown>>(
  values: T
): Promise<Partial<T>> {
  const columns = await getSupportedDepotColumns()
  const filtered: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(values)) {
    const column = DEPOT_FIELD_TO_COLUMN[key]
    if (!column) continue

    if (!columns.has(column)) {
      const hasValue = value !== undefined && value !== null && value !== ""
      const isNonEmptyArray = Array.isArray(value) && value.length > 0
      if (hasValue || isNonEmptyArray) {
        console.warn(
          `[depot-compat] champ "${key}" ignoré : la colonne "${column}" n'existe pas dans Neon`
        )
      }
      continue
    }

    filtered[key] = value
  }

  return filtered as Partial<T>
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value)
    if (!Number.isNaN(date.getTime())) return date.toISOString()
  }
  return new Date(0).toISOString()
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

function asNumber(value: unknown, fallback = 0): number {
  const numeric = typeof value === "number" ? value : Number(value)
  return Number.isFinite(numeric) ? numeric : fallback
}

/** Convertit une ligne brute (noms de colonnes SQL) en DTO utilisé par le dashboard. */
export function normalizeDepotRow(row: RawRow) {
  return {
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    district: String(row.district ?? ""),
    address: String(row.address ?? ""),
    phone: typeof row.phone === "string" ? row.phone : null,
    brands: asStringArray(row.brands),
    formats: asStringArray(row.formats),
    deliveryEnabled: Boolean(row.delivery_enabled),
    deliveryFee: asNumber(row.delivery_fee),
    deliveryDescription:
      typeof row.delivery_description === "string" ? row.delivery_description : null,
    exchangeEnabled: Boolean(row.exchange_enabled),
    exchangeFee: row.exchange_fee == null ? null : asNumber(row.exchange_fee),
    exchangeBrands: asStringArray(row.exchange_brands),
    exchangeFormats: asStringArray(row.exchange_formats),
    gasSaleEnabled: Boolean(row.gas_sale_enabled),
    gasSaleFee: row.gas_sale_fee == null ? null : asNumber(row.gas_sale_fee),
    gasSaleBrands: asStringArray(row.gas_sale_brands),
    gasSaleFormats: asStringArray(row.gas_sale_formats),
    consigneEnabled: Boolean(row.consigne_enabled),
    consigneFee: row.consigne_fee == null ? null : asNumber(row.consigne_fee),
    consigneBrands: asStringArray(row.consigne_brands),
    consigneFormats: asStringArray(row.consigne_formats),
    vendorId: String(row.vendor_id ?? ""),
    isActive: Boolean(row.is_active),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    // Rating fields
    ratingAverage: row.rating_average == null ? null : Number(row.rating_average),
    ratingCount: asNumber(row.rating_count, 0),
    badge: (row.badge as "none" | "evalue" | "recommande" | "excellent") ?? "none",
    // Rempli par getDepotRowsByVendorId / getDepotRowById.
    availableCount: 0,
    // Tarifs remplis par getDepotRowsByVendorId / getDepotRowById.
    consigneTarifs: [] as DepotTarif[],
    gasSaleTarifs: [] as DepotTarif[],
  }
}

export type VendorDepotRecord = ReturnType<typeof normalizeDepotRow>

export async function getDepotRowsByVendorId(vendorId: string): Promise<VendorDepotRecord[]> {
  const result = await db.execute(
    sql`select * from point_de_vente where vendor_id = ${vendorId} order by created_at desc`
  )
  const depots = rowsOf(result).map(normalizeDepotRow)

  const pointIds = depots.map((d) => d.id)
  const tarifsByPoint = await getDepotTarifsByPointIds(pointIds)

  // Compter les disponibilités par point de vente en une seule requête
  const availabilityCounts: Record<string, number> = {}
  if (pointIds.length > 0) {
    const escapedIds = pointIds.map((id) => `'${String(id).replace(/'/g, "''")}'`).join(", ")
    const countResult = await db.execute(
      sql.raw(
        `select point_id as id, count(*) as cnt from disponibilite where point_id in (${escapedIds}) group by point_id`
      )
    )
    for (const row of rowsOf(countResult)) {
      availabilityCounts[String(row.id)] = Number(row.cnt ?? 0)
    }
  }

  return depots.map((depot) => {
    const all = tarifsByPoint.get(depot.id) ?? []
    return {
      ...depot,
      availableCount: availabilityCounts[depot.id] ?? 0,
      consigneTarifs: all.filter((t) => t.serviceType === "consigne"),
      gasSaleTarifs: all.filter((t) => t.serviceType === "gas_sale"),
    }
  })
}

export async function getDepotRowById(id: string): Promise<VendorDepotRecord | null> {
  const result = await db.execute(sql`select * from point_de_vente where id = ${id} limit 1`)
  const row = rowsOf(result)[0]
  if (!row) return null
  const depot = normalizeDepotRow(row)

  // Compter les disponibilités de ce point
  const countResult = await db.execute(
    sql.raw(`select count(*) as cnt from disponibilite where point_id = '${String(id).replace(/'/g, "''")}'`)
  )
  const availableCount = Number(rowsOf(countResult)[0]?.cnt ?? 0)

  const tarifsByPoint = await getDepotTarifsByPointIds([id])
  const all = tarifsByPoint.get(id) ?? []
  return {
    ...depot,
    availableCount,
    consigneTarifs: all.filter((t) => t.serviceType === "consigne"),
    gasSaleTarifs: all.filter((t) => t.serviceType === "gas_sale"),
  }
}
