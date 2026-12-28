/**
 * Accès au catalogue partagé (marques et formats de bouteilles).
 *
 * Toutes les fonctions lisent depuis les tables `brand` et `gasFormat`
 * pour garantir que le formulaire de disponibilité et l'outil de recherche
 * utilisent exactement la même source de données.
 */

import { db } from "@/db"
import { brand, gasFormat } from "@/db/schema"

export type CatalogBrand = {
  id: string
  name: string
  nameKey: string
}

export type CatalogFormat = {
  id: string
  name: string
  nameKey: string
}

/** Récupère toutes les marques actives, triées par nom. */
export async function getCatalogBrands(): Promise<CatalogBrand[]> {
  const rows = await db
    .select({ id: brand.id, name: brand.name, nameKey: brand.nameKey })
    .from(brand)
    .orderBy(brand.name)
  return rows
}

/** Récupère tous les formats, triés par nom. */
export async function getCatalogFormats(): Promise<CatalogFormat[]> {
  const rows = await db
    .select({ id: gasFormat.id, name: gasFormat.name, nameKey: gasFormat.nameKey })
    .from(gasFormat)
    .orderBy(gasFormat.name)
  return rows
}
