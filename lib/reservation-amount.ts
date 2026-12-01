/** Montant forfaitaire de réservation (frais plateforme) à régler maintenant, en FCFA. */
export const RESERVATION_UNIT_AMOUNT = 500

/**
 * Calcule le montant de réservation (frais plateforme) à payer maintenant.
 * C'est un forfait unique de 500 FCFA, indépendamment de la quantité réservée.
 * Retourne `null` pour une quantité invalide.
 */
export function calculateReservationAmount(quantity: number): number | null {
  if (!Number.isInteger(quantity) || quantity < 1) return null
  return RESERVATION_UNIT_AMOUNT
}

/** Frais de réservation forfaitaire (plateforme) - payé au dépôt (unique, indépendamment de la quantité) */
export const RESERVATION_FEE_FLAT = 500

/** Type de service principal pour la réservation */
export type ReservationServiceType = "recharge" | "exchange" | "gasSale"

/**
 * Calcule le montant TOTAL à payer AU DÉPÔT (gaz + frais réservation + services).
 * C'est ce que le client paie physiquement au vendeur lors du retrait.
 * 
 * @param params - Paramètres de calcul
 * @param params.serviceType - Type de service principal: "gasSale" (bouteille complète), "exchange" (échange), "recharge" (recharge gaz)
 * @param params.gasPrice - Prix du gaz/recharge indiqué sur la disponibilité
 * @param params.quantity - Quantité de bouteilles
 * @param params.exchangeFee - Frais d'échange (si service échange) - PAR BOUTEILLE
 * @param params.gasSaleFee - Prix de la bouteille complète (si service vente bouteille) - PAR BOUTEILLE
 * @param params.deliveryFee - Frais de livraison (si service livraison) - PAR BOUTEILLE
 * @returns Montant total à payer au dépôt, ou null si quantité invalide
 */
export interface DepotTotalParams {
  serviceType?: ReservationServiceType
  gasPrice?: number | null
  quantity: number
  exchangeFee?: number | null
  gasSaleFee?: number | null
  deliveryFee?: number | null
}

export function calculateDepotTotal(params: DepotTotalParams): number | null {
  const { serviceType = "recharge", gasPrice, quantity, exchangeFee, gasSaleFee, deliveryFee } = params
  
  if (!Number.isInteger(quantity) || quantity < 1) return null
  
  let total = 0
  
  // PRIX COMMERCIAL selon le type de service :
  // - gasSale (bouteille complète) : gasSaleFee SEULEMENT (pas de gasPrice)
  // - exchange : gasPrice (prix du gaz) + exchangeFee
  // - recharge (défaut) : gasPrice SEULEMENT
  if (serviceType === "gasSale") {
    // Achat bouteille complète : le prix est gasSaleFee (prix bouteille chargée)
    // Ne PAS ajouter gasPrice
    if (gasSaleFee && gasSaleFee > 0) {
      total += gasSaleFee * quantity
    }
  } else if (serviceType === "exchange") {
    // Échange : prix du gaz (gasPrice) + frais d'échange
    if (gasPrice && gasPrice > 0) {
      total += gasPrice * quantity
    }
    if (exchangeFee && exchangeFee > 0) {
      total += exchangeFee * quantity
    }
  } else {
    // Recharge (défaut) : prix du gaz (gasPrice)
    if (gasPrice && gasPrice > 0) {
      total += gasPrice * quantity
    }
  }
  
  // Frais de réservation (500 FCFA forfaitaire) - TOUJOURS appliqué, indépendamment de la quantité
  total += RESERVATION_FEE_FLAT
  
  // Frais de livraison (PAR BOUTEILLE) - s'applique à tous les types
  if (deliveryFee && deliveryFee > 0) {
    total += deliveryFee * quantity
  }
  
  return total > 0 ? total : null
}
