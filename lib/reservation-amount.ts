/** Montant de réservation par bouteille (frais plateforme), en FCFA. */
export const RESERVATION_UNIT_AMOUNT = 500

/**
 * Calcule le montant de réservation (frais plateforme) à payer.
 * C'est 500 FCFA par bouteille réservée.
 * Retourne `null` pour une quantité invalide.
 */
export function calculateReservationAmount(quantity: number): number | null {
  if (!Number.isInteger(quantity) || quantity < 1) return null
  return RESERVATION_UNIT_AMOUNT * quantity
}

/** Frais de livraison par commande (pas par bouteille), en FCFA. */
export const DELIVERY_FEE_PER_ORDER = 1000

/** Prix du gaz par défaut (lorsqu'aucun prix personnalisé n'est défini), en FCFA. */
export const DEFAULT_GAS_PRICE = 6500

/** Type de service principal pour la réservation */
export type ReservationServiceType = "recharge" | "exchange" | "gasSale"

/**
 * Calcule le montant TOTAL à payer AU DÉPÔT (gaz + frais réservation + services).
 * C'est ce que le client paie physiquement au vendeur lors du retrait.
 * 
 * @param params - Paramètres de calcul
 * @param params.serviceType - Type de service principal: "gasSale" (bouteille complète), "exchange" (échange), "recharge" (recharge gaz)
 * @param params.gasPrice - Prix du gaz/recharge indiqué sur la disponibilité (ou point de vente)
 * @param params.quantity - Quantité de bouteilles
 * @param params.exchangeFee - Frais d'échange/consigne (si service échange) - PAR BOUTEILLE
 * @param params.gasSaleFee - Prix de la bouteille complète (si service vente bouteille) - PAR BOUTEILLE
 * @param params.deliveryFee - Frais de livraison (si service livraison) - PAR COMMANDE (pas par bouteille)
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
  // - exchange : gasPrice (prix du gaz) + exchangeFee (frais de consigne)
  // - recharge (défaut) : gasPrice SEULEMENT
  if (serviceType === "gasSale") {
    // Achat bouteille complète : le prix est gasSaleFee (prix bouteille chargée)
    // Ne PAS ajouter gasPrice
    if (gasSaleFee && gasSaleFee > 0) {
      total += gasSaleFee * quantity
    }
  } else if (serviceType === "exchange") {
    // Échange : prix du gaz (gasPrice) + frais d'échange/consigne
    const effectiveGasPrice = gasPrice && gasPrice > 0 ? gasPrice : DEFAULT_GAS_PRICE
    total += effectiveGasPrice * quantity
    if (exchangeFee && exchangeFee > 0) {
      total += exchangeFee * quantity
    }
  } else {
    // Recharge (défaut) : prix du gaz (gasPrice)
    const effectiveGasPrice = gasPrice && gasPrice > 0 ? gasPrice : DEFAULT_GAS_PRICE
    total += effectiveGasPrice * quantity
  }
  
  // Frais de réservation (500 FCFA par bouteille)
  total += RESERVATION_UNIT_AMOUNT * quantity
  
  // Frais de livraison (PAR COMMANDE, pas par bouteille) - s'applique à tous les types
  if (deliveryFee && deliveryFee > 0) {
    total += deliveryFee // Une seule fois par commande
  }
  
  return total > 0 ? total : null
}

/**
 * Calcule le montant à payer au dépôt (sans les frais de livraison)
 * Utile pour afficher le montant "retrait au dépôt" vs "livraison"
 */
export function calculateDepotTotalWithoutDelivery(params: DepotTotalParams): number | null {
  const { deliveryFee, ...rest } = params
  return calculateDepotTotal({ ...rest, deliveryFee: null })
}

/**
 * Retourne le montant des frais de livraison (une seule fois par commande)
 */
export function calculateDeliveryTotal(deliveryFee: number | null): number {
  return deliveryFee && deliveryFee > 0 ? deliveryFee : 0
}