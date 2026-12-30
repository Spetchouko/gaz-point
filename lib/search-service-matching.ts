/**
 * Logique de correspondance entre les services d'un point de vente et les
 * critères de recherche. Pure (pas d'accès DB), facilement testable.
 *
 * Utilisée par les deux routes de recherche (authentifiée et publique) pour
 * décider si un point de vente sans disponibilité de gaz doit apparaître
 * dans les résultats parce qu'il propose des services pertinents.
 */

import { gasBrandMatches, normalizeGasFormat } from "@/lib/gas-brands"

export type ServiceMatchResult = {
  hasDelivery: boolean
  hasExchange: boolean
  hasConsigne: boolean
  hasGasSale: boolean
  matches: boolean
}

/**
 * Détermine si un point de vente propose au moins un service pertinent par
 * rapport aux critères de recherche.
 *
 * - Recherche large (aucun critère de marque/format) : tout service activé
 *   est pertinent.
 * - Sinon : un service est pertinent s'il accepte la marque ET/OU le format
 *   recherchés (selon les critères fournis). La livraison est toujours
 *   pertinente (pas de marque/format associée).
 */
export function serviceMatchesCriteria(
  point: {
    deliveryEnabled: boolean
    exchangeEnabled: boolean
    exchangeBrands: string[] | null
    exchangeFormats: string[] | null
    consigneEnabled: boolean
    consigneBrands: string[] | null
    consigneFormats: string[] | null
    gasSaleEnabled: boolean
    gasSaleBrands: string[] | null
    gasSaleFormats: string[] | null
  },
  brand: string | null,
  format: string | null,
): ServiceMatchResult {
  const hasDelivery = Boolean(point.deliveryEnabled)
  const hasExchange = Boolean(point.exchangeEnabled)
  const hasConsigne = Boolean(point.consigneEnabled)
  const hasGasSale = Boolean(point.gasSaleEnabled)

  const hasAnyService = hasDelivery || hasExchange || hasConsigne || hasGasSale
  if (!hasAnyService) {
    return { hasDelivery, hasExchange, hasConsigne, hasGasSale, matches: false }
  }

  // Aucun critère de marque/format : tout service est pertinent.
  if (!brand && !format) {
    return { hasDelivery, hasExchange, hasConsigne, hasGasSale, matches: true }
  }

  // La livraison n'a pas de contrainte de marque/format.
  if (hasDelivery) {
    return { hasDelivery, hasExchange, hasConsigne, hasGasSale, matches: true }
  }

  const brandMatch = (brands: string[] | null, target: string | null): boolean => {
    if (!target) return true
    if (!brands || brands.length === 0) return false
    return brands.some((b) => gasBrandMatches(b, target))
  }
  const formatMatch = (formats: string[] | null, target: string | null): boolean => {
    if (!target) return true
    if (!formats || formats.length === 0) return false
    return formats.some((f) => normalizeGasFormat(f) === normalizeGasFormat(target))
  }

  // Échange : accepte la marque ET le format (si spécifiés).
  if (
    hasExchange &&
    brandMatch(point.exchangeBrands, brand) &&
    formatMatch(point.exchangeFormats, format)
  ) {
    return { hasDelivery, hasExchange, hasConsigne, hasGasSale, matches: true }
  }
  // Consigne : accepte la marque ET le format (si spécifiés).
  if (
    hasConsigne &&
    brandMatch(point.consigneBrands, brand) &&
    formatMatch(point.consigneFormats, format)
  ) {
    return { hasDelivery, hasExchange, hasConsigne, hasGasSale, matches: true }
  }
  // Vente bouteille complète : accepte la marque ET le format (si spécifiés).
  if (
    hasGasSale &&
    brandMatch(point.gasSaleBrands, brand) &&
    formatMatch(point.gasSaleFormats, format)
  ) {
    return { hasDelivery, hasExchange, hasConsigne, hasGasSale, matches: true }
  }

  return { hasDelivery, hasExchange, hasConsigne, hasGasSale, matches: false }
}
