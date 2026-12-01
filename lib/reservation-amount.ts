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
 * Type de service pour le calcul du montant au dépôt.
 * - "reservation" : Achat de gaz / recharge (prix du gaz sur la disponibilité)
 * - "exchange" : Échange de bouteille (prix du gaz + frais d'échange)
 * - "gasSale" : Achat de bouteille complète (prix de la bouteille complète défini par le vendeur)
 */
export type DepotAmountType = "reservation" | "exchange" | "gasSale"

/**
 * Calcule le montant TOTAL à payer AU DÉPÔT selon le type de service.
 * C'est ce que le client paie physiquement au vendeur lors du retrait.
 * 
 * @param params - Paramètres de calcul
 * @param params.amountType - Type de service : "reservation" | "exchange" | "gasSale"
 * @param params.gasPrice - Prix du gaz indiqué sur la disponibilité (pour reservation et exchange)
 * @param params.quantity - Quantité de bouteilles
 * @param params.exchangeFee - Frais d'échange (si service échange sélectionné) - PAR BOUTEILLE
 * @param params.gasSaleFee - Prix de la bouteille complète (si service vente sélectionné) - PAR BOUTEILLE
 * @param params.deliveryFee - Frais de livraison (si service livraison sélectionné) - PAR BOUTEILLE
 * @returns Montant total à payer au dépôt, ou null si quantité invalide
 */
export interface DepotTotalParams {
  amountType: DepotAmountType
  gasPrice?: number | null
  quantity: number
  exchangeFee?: number | null
  gasSaleFee?: number | null
  deliveryFee?: number | null
}

export function calculateDepotTotal(params: DepotTotalParams): number | null {
  const { amountType, gasPrice, quantity, exchangeFee, gasSaleFee, deliveryFee } = params
  
  if (!Number.isInteger(quantity) || quantity < 1) return null
  
  let total = 0
  
  // Composante commerciale selon le type de service
  switch (amountType) {
    case "gasSale":
      // Achat de bouteille complète : le prix de la bouteille complète (consigne + gaz)
      // défini par le vendeur via gasSaleFee. NE PAS ajouter gasPrice.
      if (gasSaleFee && gasSaleFee > 0) {
        total += gasSaleFee * quantity
      }
      break
      
    case "exchange":
      // Échange : prix du gaz sur la disponibilité + frais d'échange
      if (gasPrice && gasPrice > 0) {
        total += gasPrice * quantity
      }
      if (exchangeFee && exchangeFee > 0) {
        total += exchangeFee * quantity
      }
      break
      
    case "reservation":
    default:
      // Recharge / achat de gaz : prix du gaz sur la disponibilité
      if (gasPrice && gasPrice > 0) {
        total += gasPrice * quantity
      }
      break
  }
  
  // Frais de réservation (500 FCFA forfaitaire) - TOUJOURS appliqué, indépendamment de la quantité
  total += RESERVATION_FEE_FLAT
  
  // Frais de livraison (PAR BOUTEILLE) - s'applique à tous les types si livraison sélectionnée
  if (deliveryFee && deliveryFee > 0) {
    total += deliveryFee * quantity
  }
  
  return total > 0 ? total : null
}
