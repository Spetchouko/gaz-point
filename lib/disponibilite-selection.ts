/**
 * Logique pure de sélection des services de réservation.
 *
 * Trois services additionnels sont proposés :
 * - Livraison à domicile (toujours cumulable)
 * - Échange de bouteille (mutuellement exclusif avec "achat complet")
 * - Achat de bouteille complète (mutuellement exclusif avec "échange")
 *
 * Aucun service n'est obligatoire : une réservation simple de bouteille chargée
 * est toujours possible sans sélectionner de service additionnel.
 */

import type { DisponibiliteServiceKey } from "@/lib/disponibilite-view"

export const DELIVERY_FEE_PER_ORDER = 1000 // FCFA, forfait par commande
export const RESERVATION_UNIT_AMOUNT = 500 // FCFA par bouteille

/**
 * Tous les services additionnels proposés, dans l'ordre d'affichage.
 */
export const RESERVATION_SERVICE_KEYS: readonly DisponibiliteServiceKey[] = [
  "delivery",
  "exchange",
  "gasSale",
]

/**
 * Bascule (toggle) un service dans la liste des services sélectionnés.
 * - Livraison : toujours toggleable, cumulable avec tout.
 * - Échange et achat complet : mutuellement exclusifs. Sélectionner l'un
 *   désélectionne automatiquement l'autre. Un second clic sur le service déjà
 *   sélectionné le désélectionne.
 */
export function toggleDisponibiliteService(
  current: DisponibiliteServiceKey[],
  key: DisponibiliteServiceKey,
): DisponibiliteServiceKey[] {
  if (key === "delivery") {
    return current.includes("delivery")
      ? current.filter((k) => k !== "delivery")
      : [...current, "delivery"]
  }

  // Pour exchange et gasSale, on ne garde qu'un seul des deux au maximum.
  // Si ce service est déjà sélectionné, on le désélectionne.
  if (current.includes(key)) {
    return current.filter((k) => k !== key)
  }

  const withoutMain = current.filter(
    (k): k is "delivery" => k !== "exchange" && k !== "gasSale",
  )

  return [...withoutMain, key]
}

/**
 * Retourne le service principal sélectionné (échange ou achat complet),
 * null si aucun des deux n'est actif. La livraison n'est jamais un service
 * principal.
 */
export function getMainService(
  selected: DisponibiliteServiceKey[],
): "exchange" | "gasSale" | null {
  if (selected.includes("exchange")) return "exchange"
  if (selected.includes("gasSale")) return "gasSale"
  return null
}

/**
 * Vérifie si la livraison à domicile est sélectionnée.
 */
export function hasDeliverySelected(
  selected: DisponibiliteServiceKey[],
): boolean {
  return selected.includes("delivery")
}

/**
 * Vérifie si une clé donnée est le service principal sélectionné.
 */
export function isMainService(
  selected: DisponibiliteServiceKey[],
  key: DisponibiliteServiceKey,
): boolean {
  if (key === "delivery") return false
  return getMainService(selected) === key
}

/**
 * Formate le prix affiché pour un service. Retourne une chaîne prête à
 * l'affichage (ex: "1 500 FCFA / bouteille") ou une chaîne vide si aucun
 * tarif n'est renseigné.
 */
export function formatServicePrice(
  key: DisponibiliteServiceKey,
  price: number | null,
): string {
  // La livraison a un tarif forfaitaire par défaut, même sans tarif vendeur.
  const effectivePrice =
    price != null && price > 0 ? price : key === "delivery" ? DELIVERY_FEE_PER_ORDER : null
  if (effectivePrice == null) return ""
  const formatted = new Intl.NumberFormat("fr-FR").format(effectivePrice)
  if (key === "delivery") return `${formatted} FCFA`
  return `${formatted} FCFA / bouteille`
}
