/**
 * Vérifie côté serveur qu'un point de vente appartient au vendeur connecté.
 *
 * La source de vérité est la ligne lue en base : aucun identifiant vendeur
 * fourni par le navigateur n'est accepté.
 */
export function vendorOwnsDepot<
  T extends { vendorId: string | null | undefined } = {
    vendorId: string | null | undefined
  },
>(depot: T | null | undefined, vendorId: string): depot is T & { vendorId: string } {
  return Boolean(depot && depot.vendorId === vendorId)
}
