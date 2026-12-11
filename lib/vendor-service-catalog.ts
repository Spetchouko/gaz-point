/**
 * Catalogue des marques et grammages proposés dans « Mes services ».
 *
 * Module pur (aucun accès base) : il définit les valeurs initiales, la
 * normalisation anti-doublon (casse et espaces ignorés) et la règle du tarif
 * de livraison minimal. La persistance durable des valeurs ajoutées par un
 * vendeur vit côté serveur (`app/api/depot/catalog`) dans les tables
 * `brand` (marques, déjà existante) et `gas_format` (grammages).
 */

import { OFFICIAL_GAS_BRANDS } from "@/lib/gas-brands"
import { GAS_BOTTLE_FORMATS } from "@/lib/vendor-catalog"

/** Marques initiales du sélecteur « Mes services » (liste officielle). */
export const INITIAL_SERVICE_BRANDS: readonly string[] = OFFICIAL_GAS_BRANDS

/** Grammages initiaux du sélecteur « Mes services ». */
export const INITIAL_SERVICE_FORMATS: readonly string[] = GAS_BOTTLE_FORMATS

/** Tarif de livraison minimal accepté quand le service est activé (FCFA). */
export const MIN_DELIVERY_FEE_FCFA = 500

export const MAX_CATALOG_BRAND_LENGTH = 50
export const MAX_CATALOG_FORMAT_LENGTH = 30
export const MAX_DELIVERY_DESCRIPTION_LENGTH = 500

export type ServiceCatalogKind = "brand" | "format"

/**
 * Clé de comparaison d'une marque ou d'un grammage : espaces superflus
 * réduits à un seul et casse ignorée («  Bocom  Gaz » = « bocom gaz »).
 */
export function serviceCatalogKey(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase()
}

/** Nom affichable : trim + espaces superflus réduits, casse d'origine conservée. */
export function cleanServiceCatalogName(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}

/**
 * Valide et normalise une marque ou un grammage saisi par un vendeur.
 * Retourne null si la valeur est vide ou trop longue.
 */
export function parseServiceCatalogEntry(
  value: unknown,
  kind: ServiceCatalogKind,
): { name: string; key: string } | null {
  if (typeof value !== "string") return null
  const name = cleanServiceCatalogName(value)
  const max =
    kind === "brand" ? MAX_CATALOG_BRAND_LENGTH : MAX_CATALOG_FORMAT_LENGTH
  if (!name || name.length > max) return null
  return { name, key: serviceCatalogKey(name) }
}

/**
 * Fusionne plusieurs listes en supprimant les doublons (clé normalisée).
 * La première occurrence fait foi pour l'orthographe affichée.
 */
export function mergeServiceCatalogValues(
  ...lists: Array<readonly string[] | null | undefined>
): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const list of lists) {
    for (const value of list ?? []) {
      if (typeof value !== "string") continue
      const cleaned = cleanServiceCatalogName(value)
      if (!cleaned) continue
      const key = serviceCatalogKey(cleaned)
      if (seen.has(key)) continue
      seen.add(key)
      result.push(cleaned)
    }
  }
  return result
}

/** Retrouve la valeur canonique déjà présente dans une liste, ou null. */
export function findServiceCatalogValue(
  values: readonly string[],
  candidate: string,
): string | null {
  const key = serviceCatalogKey(candidate)
  if (!key) return null
  return values.find((value) => serviceCatalogKey(value) === key) ?? null
}

/**
 * Contrôle un tarif de livraison saisi (nombre ou chaîne avant conversion).
 * Retourne le montant entier en FCFA, ou null s'il est invalide ou
 * inférieur au minimum de 500 FCFA.
 */
export function parseDeliveryFee(value: unknown): number | null {
  const numeric =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.replace(/[\s\u00a0\u202f']/g, "").replace(",", "."))
        : NaN
  if (!Number.isInteger(numeric) || numeric < MIN_DELIVERY_FEE_FCFA || numeric > 10_000_000) {
    return null
  }
  return numeric
}
