import type { VendorDepotDto } from "@/lib/vendor-dashboard"

export type DepotFormMode = "create" | "edit"

export type DepotFormState = {
  name: string
  district: string
  address: string
  phone: string
  brands: string[]
  formats: string[]
  deliveryEnabled: boolean
  deliveryFee: string
  exchangeEnabled: boolean
  exchangeFee: string
  exchangeBrands: string[]
  exchangeFormats: string[]
  gasSaleEnabled: boolean
  gasSaleFee: string
  gasSaleBrands: string[]
  gasSaleFormats: string[]
  consigneEnabled: boolean
  consigneFee: string
  consigneBrands: string[]
  consigneFormats: string[]
}

const EMPTY_DEPOT_FORM: DepotFormState = {
  name: "",
  district: "",
  address: "",
  phone: "",
  brands: [],
  formats: [],
  deliveryEnabled: false,
  deliveryFee: "",
  exchangeEnabled: false,
  exchangeFee: "",
  exchangeBrands: [],
  exchangeFormats: [],
  gasSaleEnabled: false,
  gasSaleFee: "",
  gasSaleBrands: [],
  gasSaleFormats: [],
  consigneEnabled: false,
  consigneFee: "",
  consigneBrands: [],
  consigneFormats: [],
}

/**
 * Construit l'état du formulaire à partir d'un mode explicite.
 *
 * En création, aucun dépôt existant ni brouillon d'onboarding n'est utilisé :
 * chaque nouvel établissement démarre avec des champs vierges. En édition,
 * seules les données du dépôt sélectionné sont chargées.
 */
export function buildDepotFormState(
  mode: DepotFormMode,
  depot: VendorDepotDto | null
): DepotFormState {
  if (mode !== "edit" || !depot) return { ...EMPTY_DEPOT_FORM }

  return {
    name: depot.name ?? "",
    district: depot.district ?? "",
    address: depot.address ?? "",
    phone: depot.phone ?? "",
    brands: [...(depot.brands ?? [])],
    formats: [...(depot.formats ?? [])],
    deliveryEnabled: Boolean(depot.deliveryEnabled),
    deliveryFee: depot.deliveryFee != null ? String(depot.deliveryFee) : "",
    exchangeEnabled: Boolean(depot.exchangeEnabled),
    exchangeFee: depot.exchangeFee != null ? String(depot.exchangeFee) : "",
    exchangeBrands: [...(depot.exchangeBrands ?? [])],
    exchangeFormats: [...(depot.exchangeFormats ?? [])],
    gasSaleEnabled: Boolean(depot.gasSaleEnabled),
    gasSaleFee: depot.gasSaleFee != null ? String(depot.gasSaleFee) : "",
    gasSaleBrands: [...(depot.gasSaleBrands ?? [])],
    gasSaleFormats: [...(depot.gasSaleFormats ?? [])],
    consigneEnabled: Boolean(depot.consigneEnabled),
    consigneFee: depot.consigneFee != null ? String(depot.consigneFee) : "",
    consigneBrands: [...(depot.consigneBrands ?? [])],
    consigneFormats: [...(depot.consigneFormats ?? [])],
  }
}
