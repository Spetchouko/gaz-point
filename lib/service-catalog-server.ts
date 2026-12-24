// Server only : persistance du catalogue marques / grammages « Mes services ».

import { randomUUID } from "node:crypto"
import { asc } from "drizzle-orm"
import { db } from "@/db"
import { brand, gasFormat } from "@/db/schema"
import {
  INITIAL_SERVICE_BRANDS,
  INITIAL_SERVICE_FORMATS,
  findServiceCatalogValue,
  mergeServiceCatalogValues,
  parseServiceCatalogEntry,
  type ServiceCatalogKind,
} from "@/lib/vendor-service-catalog"

export type ServiceCatalogLists = { brands: string[]; formats: string[] }

async function listBrandNames(): Promise<string[]> {
  try {
    const rows = await db
      .select({ name: brand.name })
      .from(brand)
      .orderBy(asc(brand.nameKey))
    return rows.map((row) => row.name)
  } catch (error) {
    console.warn(
      "[service-catalog] lecture des marques impossible :",
      error instanceof Error ? error.message : String(error),
    )
    return []
  }
}

async function listFormatNames(): Promise<string[]> {
  try {
    const rows = await db
      .select({ name: gasFormat.name })
      .from(gasFormat)
      .orderBy(asc(gasFormat.nameKey))
    return rows.map((row) => row.name)
  } catch (error) {
    // Table gas_format absente avant l'application de la migration 0026 :
    // les grammages initiaux restent proposés, rien ne casse côté lecture.
    console.warn(
      "[service-catalog] lecture des grammages impossible :",
      error instanceof Error ? error.message : String(error),
    )
    return []
  }
}

/**
 * Liste le catalogue complet : valeurs initiales officielles d'abord, puis
 * valeurs enregistrées durablement en base (marques ajoutées par les
 * vendeurs, grammages personnalisés), sans doublon insensible à la casse.
 */
export async function listServiceCatalog(): Promise<ServiceCatalogLists> {
  const [dbBrands, dbFormats] = await Promise.all([
    listBrandNames(),
    listFormatNames(),
  ])
  return {
    brands: mergeServiceCatalogValues(INITIAL_SERVICE_BRANDS, dbBrands),
    formats: mergeServiceCatalogValues(INITIAL_SERVICE_FORMATS, dbFormats),
  }
}

export type CreateServiceCatalogEntryResult =
  | { ok: true; value: string; created: boolean; duplicate: boolean; catalog: ServiceCatalogLists }
  | { ok: false; error: string }

/**
 * Enregistre durablement une marque ou un grammage ajouté par un vendeur.
 * Si la valeur existe déjà (hors casse/espaces), la valeur canonique
 * existante est retournée sans créer de doublon.
 */
export async function createServiceCatalogEntry(
  kind: ServiceCatalogKind,
  rawValue: unknown,
): Promise<CreateServiceCatalogEntryResult> {
  const parsed = parseServiceCatalogEntry(rawValue, kind)
  if (!parsed) {
    return {
      ok: false,
      error:
        kind === "brand"
          ? "La marque est invalide (50 caractères maximum)."
          : "Le grammage est invalide (30 caractères maximum).",
    }
  }

  const catalog = await listServiceCatalog()
  const existing = findServiceCatalogValue(
    kind === "brand" ? catalog.brands : catalog.formats,
    parsed.name,
  )
  if (existing) {
    return { ok: true, value: existing, created: false, duplicate: true, catalog }
  }

  const id = randomUUID()
  try {
    if (kind === "brand") {
      await db.insert(brand).values({ id, name: parsed.name, nameKey: parsed.key })
    } else {
      await db.insert(gasFormat).values({ id, name: parsed.name, nameKey: parsed.key })
    }
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    if (code === "23505") {
      // Course entre deux ajouts simultanés : la valeur canonique existe.
      const refreshed = await listServiceCatalog()
      const found = findServiceCatalogValue(
        kind === "brand" ? refreshed.brands : refreshed.formats,
        parsed.name,
      )
      if (found) {
        return { ok: true, value: found, created: false, duplicate: true, catalog: refreshed }
      }
    }
    throw error
  }

  return {
    ok: true,
    value: parsed.name,
    created: true,
    duplicate: false,
    catalog: await listServiceCatalog(),
  }
}
