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
}

// Official GazPoints brand list (source: lib/gas-brands.ts OFFICIAL_GAS_BRANDS)
export const OFFICIAL_GAS_BRANDS = [
  "Tradex Gaz",
  "SCTM Gaz",
  "TotalEnergies",
  "Bocom",
  "Green Oil",
  "AfriGaz",
  "Neptune Gaz",
  "Ola Gaz",
  "MRS",
  "PleinGaz",
] as const

export type OfficialGasBrand = (typeof OFFICIAL_GAS_BRANDS)[number]

// Official grammages list
export const OFFICIAL_GAS_FORMATS = [
  "6 kg",
  "12,5 kg",
  "15 kg",
  "25 kg",
  "32 kg",
  "35 kg",
  "50 kg",
] as const

// Helper to get all brands as plain strings (for form state that doesn't use as const)
export const ALL_BRANDS_STRINGS = [...OFFICIAL_GAS_BRANDS]

// Helper to get all formats as plain strings
export const ALL_FORMATS_STRINGS = [...OFFICIAL_GAS_FORMATS]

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
}

/**
 * Construit l'état du formulaire à partir d'un mode explicite.
 *
 * En création, aucun dépôt existant ni brouillon d'onboarding n'est utilisé :
 * chaque nouvel établissement démarre avec des champs vides. En édition,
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
  }
}