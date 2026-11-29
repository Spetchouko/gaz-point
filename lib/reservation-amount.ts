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

/**
 * Calcule le montant TOTAL à payer AU DÉPÔT (gaz + frais réservation + services).
 * C'est ce que le client paie physiquement au vendeur lors du retrait.
 * 
 * @param params - Paramètres de calcul
 * @param params.gasPrice - Prix du gaz indiqué par le vendeur (sur disponibilité ou point de vente)
 * @param params.quantity - Quantité de bouteilles
 * @param params.exchangeFee - Frais d'échange (si service échange sélectionné) - PAR BOUTEILLE
 * @param params.gasSaleFee - Frais de vente bouteille (si service vente sélectionné) - PAR BOUTEILLE
 * @param params.deliveryFee - Frais de livraison (si service livraison sélectionné) - PAR BOUTEILLE
 * @returns Montant total à payer au dépôt, ou null si quantité invalide
 */
export interface DepotTotalParams {
  gasPrice?: number | null
  quantity: number
  exchangeFee?: number | null
  gasSaleFee?: number | null
  deliveryFee?: number | null
}

export function calculateDepotTotal(params: DepotTotalParams): number | null {
  const { gasPrice, quantity, exchangeFee, gasSaleFee, deliveryFee } = params
  
  if (!Number.isInteger(quantity) || quantity < 1) return null
  
  let total = 0
  
  // Prix du gaz (prix de la bouteille × quantité)
  if (gasPrice && gasPrice > 0) {
    total += gasPrice * quantity
  }
  
  // Frais de réservation (500 FCFA forfaitaire) - TOUJOURS appliqué, indépendamment de la quantité
  total += RESERVATION_FEE_FLAT
  
  // Frais d'échange (PAR BOUTEILLE)
  if (exchangeFee && exchangeFee > 0) {
    total += exchangeFee * quantity
  }
  
  // Frais de vente bouteille (PAR BOUTEILLE)
  if (gasSaleFee && gasSaleFee > 0) {
    total += gasSaleFee * quantity
  }
  
  // Frais de livraison (PAR BOUTEILLE)
  if (deliveryFee && deliveryFee > 0) {
    total += deliveryFee * quantity
  }
  
  return total > 0 ? total : null
}
