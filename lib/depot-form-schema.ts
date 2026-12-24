import { z } from "zod"
import { depotTarifKey } from "@/lib/vendor-tarif-form"
import {
  MAX_DELIVERY_DESCRIPTION_LENGTH,
  MIN_DELIVERY_FEE_FCFA,
  parseDeliveryFee,
} from "@/lib/vendor-service-catalog"

/** Tarif de service déjà converti (prix numérique validé) envoyé à l'API. */
export const depotTarifRowSchema = z.object({
  id: z.string().max(64).optional(),
  brand: z.string().trim().min(1).max(50),
  format: z.string().trim().min(1).max(30),
  price: z.number().int().min(0).max(10_000_000),
  isActive: z.boolean().optional(),
})

export type DepotTarifRowValues = z.infer<typeof depotTarifRowSchema>

/**
 * Schéma de validation pour le formulaire de création / modification d'un
 * point de vente. Il couvre les informations du dépôt et la section
 * « Mes services » (livraison, échange de bouteilles, bouteille complète),
 * persistées dans Neon via les routes dépôt et tarifs existantes.
 */
export const depotFormSchema = z
  .object({
    // SECTION A — Informations générales
    name: z.string().min(2, "Le nom doit contenir au moins 2 caractères").max(100),
    isActive: z.boolean(),

    // SECTION B — Localisation
    district: z.string().min(2, "Le quartier / ville est requis").max(100),
    address: z.string().min(5, "L'adresse est trop courte").max(200),
    addressComplement: z.string().max(200).optional().or(z.literal("")),

    // SECTION C — Coordonnées
    phone: z.string().max(30).optional().or(z.literal("")),

    // SECTION D — Catalogue de bouteilles (requis par le serveur)
    brands: z
      .array(z.string().min(1).max(50))
      .min(1, "Sélectionnez au moins une marque"),
    formats: z
      .array(z.string().min(1).max(30))
      .min(1, "Sélectionnez au moins un grammage"),

    // SECTION E — Mes services
    deliveryEnabled: z.boolean(),
    deliveryFee: z.string().max(20),
    deliveryDescription: z
      .string()
      .max(MAX_DELIVERY_DESCRIPTION_LENGTH)
      .optional()
      .or(z.literal("")),
    exchangeEnabled: z.boolean(),
    exchangeTarifs: z.array(depotTarifRowSchema),
    gasSaleEnabled: z.boolean(),
    gasSaleTarifs: z.array(depotTarifRowSchema),
  })
  .superRefine((values, ctx) => {
    if (values.deliveryEnabled && parseDeliveryFee(values.deliveryFee) === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deliveryFee"],
        message: `Les frais de livraison doivent être d'au moins ${MIN_DELIVERY_FEE_FCFA} FCFA`,
      })
    }
    const checkDuplicates = (
      tarifs: DepotTarifRowValues[],
      path: "exchangeTarifs" | "gasSaleTarifs",
      label: string,
    ) => {
      const seen = new Set<string>()
      for (const tarif of tarifs) {
        const key = depotTarifKey(tarif.brand, tarif.format)
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [path],
            message: `Tarifs ${label} : une même marque et un même grammage ne peuvent pas être répétés.`,
          })
          return
        }
        seen.add(key)
      }
    }
    checkDuplicates(values.exchangeTarifs, "exchangeTarifs", "d'échange")
    checkDuplicates(values.gasSaleTarifs, "gasSaleTarifs", "de vente complète")
  })

export type DepotFormValues = z.infer<typeof depotFormSchema>

/**
 * Valeurs par défaut du formulaire de création.
 */
export const defaultDepotFormValues: DepotFormValues = {
  name: "",
  isActive: true,
  district: "",
  address: "",
  addressComplement: "",
  phone: "",
  brands: [],
  formats: [],
  deliveryEnabled: false,
  deliveryFee: "1000",
  deliveryDescription: "",
  exchangeEnabled: false,
  exchangeTarifs: [],
  gasSaleEnabled: false,
  gasSaleTarifs: [],
}

/**
 * Mappe les valeurs du formulaire vers les colonnes de la base de données.
 * Le champ addressComplement est fusionné dans address pour l'enregistrement.
 * Les services désactivés conservent leur configuration (tarifs et frais
 * transmis tels quels) : seul l'interrupteur gouverne la présentation client.
 */
export function mapFormToDepot(values: DepotFormValues) {
  const cleanedFee = Number(
    String(values.deliveryFee).replace(/[\s\u00a0\u202f']/g, "").replace(",", "."),
  )
  const deliveryDescription = values.deliveryDescription?.trim() || null
  return {
    name: values.name,
    district: values.district,
    address: values.addressComplement
      ? `${values.address} (${values.addressComplement})`
      : values.address,
    phone: values.phone || null,
    isActive: values.isActive,
    brands: values.brands,
    formats: values.formats,
    deliveryEnabled: values.deliveryEnabled,
    deliveryFee:
      Number.isInteger(cleanedFee) && cleanedFee >= 0 ? cleanedFee : 0,
    deliveryDescription,
    exchangeEnabled: values.exchangeEnabled,
    consigneEnabled: values.exchangeEnabled,
    exchangeTarifs: values.exchangeTarifs,
    consigneTarifs: values.exchangeTarifs,
    gasSaleEnabled: values.gasSaleEnabled,
    gasSaleTarifs: values.gasSaleTarifs,
  }
}
