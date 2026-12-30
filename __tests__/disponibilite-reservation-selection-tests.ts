import {
  formatServicePrice,
  getMainService,
  hasDeliverySelected,
  isMainService,
  toggleDisponibiliteService,
} from "@/lib/disponibilite-selection"
import { formatPrice } from "@/lib/gaz"
import { DELIVERY_FEE_PER_ORDER } from "@/lib/reservation-amount"
import type { DisponibiliteServiceKey } from "@/lib/disponibilite-view"

let pass = 0
const failures: string[] = []

function expectEq(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name} — got ${JSON.stringify(actual)} / want ${JSON.stringify(expected)}`)
  }
}

console.log("Bascule unique des choix de réservation")

let selected: DisponibiliteServiceKey[] = []

// 1. Aucun service sélectionné par défaut (services entièrement facultatifs)
expectEq("aucun service au départ", selected, [])
expectEq("aucun service principal au départ", getMainService(selected), null)
expectEq("livraison absente au départ", hasDeliverySelected(selected), false)

// 2. Échange de bouteille : sélection puis désélection
selected = toggleDisponibiliteService(selected, "exchange")
expectEq("échange sélectionné", selected, ["exchange"])
expectEq("service principal échange", getMainService(selected), "exchange")
selected = toggleDisponibiliteService(selected, "exchange")
expectEq("échange désélectionné au second clic", selected, [])
expectEq("aucun service principal", getMainService(selected), null)

// 2. Achat de bouteille complète : sélection puis désélection
selected = toggleDisponibiliteService(selected, "gasSale")
expectEq("vente complète sélectionnée", selected, ["gasSale"])
expectEq("service principal vente complète", getMainService(selected), "gasSale")
selected = toggleDisponibiliteService(selected, "gasSale")
expectEq("vente complète désélectionnée au second clic", selected, [])

// 3. Livraison à domicile : sélection puis désélection
selected = toggleDisponibiliteService(selected, "delivery")
expectEq("livraison sélectionnée", selected, ["delivery"])
expectEq("livraison présente", hasDeliverySelected(selected), true)
selected = toggleDisponibiliteService(selected, "delivery")
expectEq("livraison désélectionnée au second clic", selected, [])
expectEq("livraison absente", hasDeliverySelected(selected), false)

// 4. Livraison + Échange
selected = toggleDisponibiliteService(selected, "delivery")
selected = toggleDisponibiliteService(selected, "exchange")
expectEq("livraison + échange", selected, ["delivery", "exchange"])
selected = toggleDisponibiliteService(selected, "delivery")
expectEq("retrait de la livraison conserve l'échange", selected, ["exchange"])

// 5. Livraison + Vente complète
selected = toggleDisponibiliteService(selected, "exchange")
selected = toggleDisponibiliteService(selected, "gasSale")
expectEq("échange remplacé par vente complète", selected, ["gasSale"])
selected = toggleDisponibiliteService(selected, "delivery")
expectEq("livraison + vente complète", selected, ["gasSale", "delivery"])

// 6. Exclusion échange / vente complète
selected = toggleDisponibiliteService(selected, "exchange")
expectEq("vente complète exclue lors de la sélection échange", selected, ["delivery", "exchange"])
expectEq(
  "un seul service principal",
  isMainService(selected, getMainService(selected)!),
  true
)
expectEq(
  "jamais les deux services principaux",
  selected.filter((key) => isMainService(selected, key)),
  ["exchange"]
)

// 7. Tarif unique par service
expectEq(
  "livraison : tarif unique sans double FCFA",
  formatServicePrice("delivery", null),
  formatPrice(DELIVERY_FEE_PER_ORDER)
)
expectEq(
  "échange : tarif vendeur unique",
  formatServicePrice("exchange", 6500),
  `${formatPrice(6500)} / bouteille`
)
expectEq(
  "vente complète : tarif vendeur unique",
  formatServicePrice("gasSale", 7200),
  `${formatPrice(7200)} / bouteille`
)
expectEq("échange sans tarif vendeur", formatServicePrice("exchange", null), "")
expectEq("vente complète sans tarif vendeur", formatServicePrice("gasSale", null), "")
expectEq(
  "aucun doublon FCFA dans les libellés",
  [formatServicePrice("delivery", null), formatServicePrice("exchange", 6500), formatServicePrice("gasSale", null)]
    .some((label) => label.includes("FCFA FCFA")),
  false
)
expectEq(
  "aucun texte explicatif ajouté",
  [formatServicePrice("delivery", null), formatServicePrice("exchange", null), formatServicePrice("gasSale", null)]
    .every((label) => !label.includes("Tarif configuré")),
  true
)

console.log(`\n${pass} pass, ${failures.length} fail`)
if (failures.length > 0) process.exit(1)
