import { readFileSync } from "node:fs"
import path from "node:path"
import {
  DEPOT_FORM_STEPS,
  DEPOT_FORM_STEP_COUNT,
  LAST_DEPOT_FORM_STEP_INDEX,
  canNavigateToStep,
  isStepCompleted,
  isValidStepIndex,
  nextStepIndex,
  previousStepIndex,
} from "@/lib/depot-form-steps"

let pass = 0
const failures: string[] = []

function expectEq(name: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name} — got ${String(actual)} / want ${String(expected)}`)
  }
}

function expectTrue(name: string, value: boolean) {
  expectEq(name, value, true)
}

function readProjectFile(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8")
}

console.log("\n1. Structure du parcours (3 étapes, ordre et champs)")

expectEq("nombre d'étapes", DEPOT_FORM_STEP_COUNT, 3)
expectEq("dernière étape = index 2", LAST_DEPOT_FORM_STEP_INDEX, 2)
expectEq(
  "ordre des étapes",
  DEPOT_FORM_STEPS.map((s) => s.label).join(" | "),
  "Informations générales | Mes services | Tarifs et récapitulatif",
)
expectEq(
  "étape 1 : champs validés avant Suivant",
  DEPOT_FORM_STEPS[0]?.fields.join(","),
  "name,isActive,district,address,addressComplement,phone,brands,formats",
)
expectEq(
  "étape 2 : champs validés avant Suivant",
  DEPOT_FORM_STEPS[1]?.fields.join(","),
  "deliveryEnabled,deliveryFee,deliveryDescription,exchangeEnabled,gasSaleEnabled",
)
expectEq("étape 3 : récapitulatif sans champ à revalider", DEPOT_FORM_STEPS[2]?.fields.length, 0)

console.log("\n2. Navigation pure (bornes et accès direct)")

expectEq("suivant depuis l'étape 1", nextStepIndex(0), 1)
expectEq("suivant depuis l'étape 2", nextStepIndex(1), 2)
expectEq("suivant borné à la dernière étape", nextStepIndex(2), 2)
expectEq("précédent depuis le récapitulatif", previousStepIndex(2), 1)
expectEq("précédent borné à la première étape", previousStepIndex(0), 0)

expectEq("index 0 valide", isValidStepIndex(0), true)
expectEq("index 2 valide", isValidStepIndex(2), true)
expectEq("index 3 rejeté", isValidStepIndex(3), false)
expectEq("index négatif rejeté", isValidStepIndex(-1), false)

expectTrue("retour direct à l'étape 1 autorisé", canNavigateToStep(0, 2))
expectTrue("étape déjà atteinte autorisée", canNavigateToStep(2, 2))
expectEq("saut en avant jamais atteint refusé", canNavigateToStep(2, 0), false)
expectEq("saut d'une étape refusé si non atteinte", canNavigateToStep(1, 0), false)
expectEq("index hors bornes refusé", canNavigateToStep(3, 2), false)

console.log("\n3. Étapes terminées (progression cohérente au retour)")

expectEq("étape dépassée et validée = terminée", isStepCompleted(0, 1, 0), true)
expectEq("étape courante jamais terminée", isStepCompleted(1, 1, 1), false)
expectEq("étape non validée non terminée", isStepCompleted(0, 2, -1), false)
expectEq("retour à l'étape 1 : elle redevient courante", isStepCompleted(0, 0, 0), false)
expectEq("étape 2 terminée au récapitulatif", isStepCompleted(1, 2, 1), true)

console.log("\n4. Formulaire : une seule étape à la fois, navigation et garde anti double soumission")

const form = readProjectFile("app/_components/vendor/depot-form.tsx")
expectTrue("stepper affiché dans le formulaire", form.includes("DepotFormStepper"))
expectTrue("étape 1 affichée conditionnellement", form.includes("currentStep === 0"))
expectTrue("étape 2 affichée conditionnellement", form.includes("currentStep === 1"))
expectTrue("étape 3 affichée conditionnellement", form.includes("currentStep === 2"))
expectTrue("bouton Précédent présent", form.includes("Précédent"))
expectTrue("bouton Suivant présent", form.includes("Suivant"))
expectTrue("validation de l'étape 1 avant Suivant (trigger)", form.includes("form.trigger(generalFields)"))
expectTrue("validation des tarifs de l'étape 2 avant Suivant", form.includes("validateServicesStep"))
expectTrue("garde anti double soumission (ref)", form.includes("submittingRef"))
expectTrue("garde anti double avance (ref)", form.includes("advancingRef"))
expectTrue("libellé création exact", form.includes("Créer le point de vente"))
expectTrue("libellé modification exact", form.includes("Enregistrer les modifications"))
expectTrue("enregistrement final seulement à la dernière étape", form.includes("submitFinalValues"))
expectTrue("sections services réutilisées (étape 2)", form.includes("DepotServicesSection"))
expectTrue("récapitulatif des tarifs présent", form.includes("DepotSummaryTarifs"))
expectTrue("retour direct aux étapes depuis le récapitulatif", form.includes("goToStep(0)") && form.includes("goToStep(1)"))

console.log("\n5. Stepper : progression accessible et compacte mobile")

const stepper = readProjectFile("app/_components/vendor/depot-form-stepper.tsx")
expectTrue("aria-current sur l'étape active", stepper.includes('aria-current={isCurrent ? "step" : undefined}'))
expectTrue("icône de validation sur les étapes terminées", stepper.includes("Check"))
expectTrue("barre de progression", stepper.includes('role="progressbar"'))
expectTrue("texte compact mobile (Étape X sur total)", stepper.includes("Étape {currentStep + 1} sur {total}"))
expectTrue("étape non atteinte non cliquable", stepper.includes("!reachable"))

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
