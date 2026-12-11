import type { DepotFormValues } from "@/lib/depot-form-schema"

/**
 * Parcours guidé du formulaire de point de vente (création et modification).
 *
 * Module pur : il décrit les trois étapes, les champs validés à chacune et
 * les règles de navigation. Le composant `DepotForm` garde l'état (react
 * hook form + propositions tarifaires) au dessus des étapes : changer
 * d'étape ne perd jamais les données saisies.
 */

export type DepotFormStepId = "general" | "services" | "summary"

export type DepotFormStep = {
  id: DepotFormStepId
  label: string
  /**
   * Champs du formulaire validés avant de quitter l'étape.
   * Vide pour le récapitulatif : toute la validation a déjà eu lieu.
   */
  fields: Array<keyof DepotFormValues>
}

export const DEPOT_FORM_STEPS: DepotFormStep[] = [
  {
    id: "general",
    label: "Informations générales",
    fields: [
      "name",
      "isActive",
      "district",
      "address",
      "addressComplement",
      "phone",
      "brands",
      "formats",
    ],
  },
  {
    id: "services",
    label: "Mes services",
    fields: [
      "deliveryEnabled",
      "deliveryFee",
      "deliveryDescription",
      "exchangeEnabled",
      "gasSaleEnabled",
    ],
  },
  {
    id: "summary",
    label: "Tarifs et récapitulatif",
    fields: [],
  },
]

export const DEPOT_FORM_STEP_COUNT = DEPOT_FORM_STEPS.length
export const LAST_DEPOT_FORM_STEP_INDEX = DEPOT_FORM_STEP_COUNT - 1

export function isValidStepIndex(index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < DEPOT_FORM_STEP_COUNT
}

/**
 * Navigation directe vers une étape : autorisée seulement vers une étape
 * déjà atteinte (donc déjà validée une fois), jamais en avant au delà.
 */
export function canNavigateToStep(targetIndex: number, maxReachedIndex: number): boolean {
  return (
    isValidStepIndex(targetIndex) &&
    isValidStepIndex(maxReachedIndex) &&
    targetIndex <= maxReachedIndex
  )
}

/** Étape suivante après validation réussie, bornée à la dernière étape. */
export function nextStepIndex(currentIndex: number): number {
  return Math.min(currentIndex + 1, LAST_DEPOT_FORM_STEP_INDEX)
}

/** Étape précédente, bornée à la première étape. */
export function previousStepIndex(currentIndex: number): number {
  return Math.max(currentIndex - 1, 0)
}

/** Une étape est terminée quand elle a été validée et dépassée. */
export function isStepCompleted(index: number, currentIndex: number, validatedIndex: number): boolean {
  return isValidStepIndex(index) && index < currentIndex && index <= validatedIndex
}
