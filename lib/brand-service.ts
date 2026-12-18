/**
 * Service centralisé de gestion des marques de bouteilles de gaz.
 *
 * Fournit la source unique de données pour les marques actives
 * utilisées dans toutes les listes déroulantes de la plateforme.
 *
 * La persistance vit dans la table Neon `brand`. Ce module ne fait
 * que lire/écrire via Drizzle, sans logique métier superflue.
 */

import { asc, eq } from "drizzle-orm"
import { db } from "@/db"
import { brand } from "@/db/schema"

export type Brand = {
  id: string
  name: string
  status: "active" | "pending"
}

/**
 * Liste toutes les marques actives, triées par nom.
 * Utilisée pour alimenter les listes déroulantes publiques et vendeur.
 */
export async function getActiveBrands(): Promise<Brand[]> {
  try {
    const rows = await db
      .select({
        id: brand.id,
        name: brand.name,
        status: brand.status,
      })
      .from(brand)
      .where(eq(brand.status, "active"))
      .orderBy(asc(brand.name))

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      status: row.status as "active" | "pending",
    }))
  } catch (error) {
    console.error("[brand-service] getActiveBrands error:", error)
    return []
  }
}

/**
 * Liste toutes les marques en statut 'pending' (en attente de validation admin).
 * Utilisée par l'interface d'administration pour valider ou rejeter.
 */
export async function getPendingBrands(): Promise<Brand[]> {
  try {
    const rows = await db
      .select({
        id: brand.id,
        name: brand.name,
        status: brand.status,
      })
      .from(brand)
      .where(eq(brand.status, "pending"))
      .orderBy(asc(brand.createdAt))

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      status: row.status as "active" | "pending",
    }))
  } catch (error) {
    console.error("[brand-service] getPendingBrands error:", error)
    return []
  }
}

/**
 * Récupère une marque par son ID.
 */
export async function getBrandById(id: string): Promise<Brand | null> {
  try {
    const [row] = await db
      .select({
        id: brand.id,
        name: brand.name,
        status: brand.status,
      })
      .from(brand)
      .where(eq(brand.id, id))
      .limit(1)
    if (!row) return null
    return {
      id: row.id,
      name: row.name,
      status: row.status as "active" | "pending",
    }
  } catch (error) {
    console.error("[brand-service] getBrandById error:", error)
    return null
  }
}

/**
 * Approuve une marque en attente : passe son statut à 'active'.
 */
export async function approveBrand(id: string): Promise<boolean> {
  try {
    const result = await db
      .update(brand)
      .set({ status: "active" })
      .where(eq(brand.id, id))
      .returning({ id: brand.id })
    return result.length > 0
  } catch (error) {
    console.error("[brand-service] approveBrand error:", error)
    return false
  }
}

/**
 * Rejette une marque en attente : la supprime de la base (jamais activée).
 */
export async function rejectBrand(id: string): Promise<boolean> {
  try {
    const result = await db
      .delete(brand)
      .where(eq(brand.id, id))
      .returning({ id: brand.id })
    return result.length > 0
  } catch (error) {
    console.error("[brand-service] rejectBrand error:", error)
    return false
  }
}

/**
 * Normalise un nom de marque pour la comparaison (casse + espaces).
 */
export function normalizeBrandName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase()
}
