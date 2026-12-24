import { readFileSync } from "node:fs"
import path from "node:path"
import {
  DEPOT_INFO_SERVICE_TITLES,
  getActiveDepotInfoServices,
  type DepotInfoServicesInput,
} from "@/lib/depot-info-services"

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

function titles(input: DepotInfoServicesInput): string {
  return getActiveDepotInfoServices(input)
    .map((s) => s.title)
    .join(" | ")
}

const ALL_TITLES =
  "Livraison à domicile | Échange de bouteilles (consigne) | Achat de bouteille avec gaz complet"

console.log("\n1. Intitulés officiels : exactement trois services, aucun générique")

expectEq("titre livraison", DEPOT_INFO_SERVICE_TITLES.delivery, "Livraison à domicile")
expectEq(
  "titre consigne",
  DEPOT_INFO_SERVICE_TITLES.exchangeConsigne,
  "Échange de bouteilles (consigne)",
)
expectEq(
  "titre gaz complet",
  DEPOT_INFO_SERVICE_TITLES.gasSaleComplete,
  "Achat de bouteille avec gaz complet",
)
expectEq("nombre de services officiels", Object.keys(DEPOT_INFO_SERVICE_TITLES).length, 3)

console.log("\n2. Configurations des points de vente (activation réelle uniquement)")

const baseTarifs = {
  consigneTarifs: [{ brand: "Tradex Gaz", format: "12,5 kg", price: 1500 }],
  gasSaleTarifs: [{ brand: "Tradex Gaz", format: "12,5 kg", price: 9500 }],
}

expectEq(
  "trois services activés",
  titles({
    deliveryEnabled: true,
    deliveryFee: 1000,
    exchangeEnabled: true,
    gasSaleEnabled: true,
    ...baseTarifs,
  }),
  ALL_TITLES,
)
expectEq(
  "livraison uniquement",
  titles({ deliveryEnabled: true, deliveryFee: 800 }),
  "Livraison à domicile",
)
expectEq(
  "consigne uniquement (interrupteur échange)",
  titles({ exchangeEnabled: true, ...baseTarifs }),
  "Échange de bouteilles (consigne)",
)
expectEq(
  "consigne uniquement (ancien interrupteur consigne seul)",
  titles({ consigneEnabled: true, ...baseTarifs }),
  "Échange de bouteilles (consigne)",
)
expectEq(
  "gaz complet uniquement",
  titles({ gasSaleEnabled: true, ...baseTarifs }),
  "Achat de bouteille avec gaz complet",
)
expectEq(
  "aucun service activé",
  titles({ deliveryEnabled: false, exchangeEnabled: false, gasSaleEnabled: false }),
  "",
)
expectEq("aucun champ renseigné", titles({}), "")
expectEq(
  "service désactivé jamais présenté malgré des tarifs configurés",
  titles({
    deliveryEnabled: false,
    deliveryFee: 1000,
    exchangeEnabled: false,
    consigneEnabled: false,
    gasSaleEnabled: false,
    ...baseTarifs,
  }),
  "",
)

console.log("\n3. Tarifs réels par marque + grammage (masqués exclus, rien d'inventé)")

const allActive = getActiveDepotInfoServices({
  deliveryEnabled: true,
  deliveryFee: 1500,
  deliveryDescription: "  Livraison sous 2 h dans le quartier  ",
  exchangeEnabled: true,
  consigneTarifs: [
    { brand: "Tradex Gaz", format: "12,5 kg", price: 1500 },
    { brand: "SCTM Gaz", format: "6 kg", price: 900, isActive: false },
  ],
  gasSaleEnabled: true,
  gasSaleTarifs: [{ brand: "Bocom", format: "25 kg", price: 22000 }],
})
const delivery = allActive[0]
const consigne = allActive[1]
const gazComplet = allActive[2]

expectEq("livraison : tarif configuré par le vendeur", delivery?.fee, 1500)
expectEq("livraison : conditions nettoyées", delivery?.description, "Livraison sous 2 h dans le quartier")
expectEq("consigne : un seul tarif actif", consigne?.tarifs?.length, 1)
expectEq("consigne : tarif marque", consigne?.tarifs?.[0]?.brand, "Tradex Gaz")
expectEq("consigne : tarif grammage", consigne?.tarifs?.[0]?.format, "12,5 kg")
expectEq("consigne : tarif prix", consigne?.tarifs?.[0]?.price, 1500)
expectEq("consigne : pas de frais générique quand tarifs présents", consigne?.fee, undefined)
expectEq("gaz complet : tarif marque", gazComplet?.tarifs?.[0]?.brand, "Bocom")
expectEq("gaz complet : tarif grammage", gazComplet?.tarifs?.[0]?.format, "25 kg")
expectEq("gaz complet : tarif prix", gazComplet?.tarifs?.[0]?.price, 22000)
expectEq(
  "aucun titre générique dans la sortie",
  titles({
    deliveryEnabled: true,
    exchangeEnabled: true,
    gasSaleEnabled: true,
    ...baseTarifs,
  }).includes("Échange |"),
  false,
)

console.log("\n4. Repli legacy : anciennes valeurs réutilisées, sans service supplémentaire")

const legacy = getActiveDepotInfoServices({
  exchangeEnabled: true,
  exchangeFee: 2000,
  exchangeBrands: ["Tradex Gaz", " tradex gaz "],
  exchangeFormats: ["12,5 kg"],
  consigneFee: 1800,
  consigneBrands: ["SCTM Gaz"],
  consigneFormats: ["12,5 kg", "6 kg"],
  consigneTarifs: [{ brand: "Ola Gaz", format: "15 kg", price: 500, isActive: false }],
  gasSaleEnabled: true,
  gasSaleFee: 8000,
  gasSaleBrands: ["Bocom"],
  gasSaleTarifs: [],
})
expectEq("legacy consigne : frais unique échange prioritaire", legacy[0]?.fee, 2000)
expectEq(
  "legacy consigne : marques/grammages dédoublonnés casse/espaces",
  legacy[0]?.details?.join(","),
  "Tradex Gaz,SCTM Gaz,12,5 kg,6 kg",
)
expectEq("legacy consigne : titre officiel conservé", legacy[0]?.title, "Échange de bouteilles (consigne)")
expectEq("legacy gaz : frais unique", legacy[1]?.fee, 8000)
expectEq("legacy gaz : marque en détail", legacy[1]?.details?.join(","), "Bocom")
expectEq("legacy : toujours deux services, jamais trois cartes doublon", legacy.length, 2)

console.log("\n5. Pages de consultation : helper partagé, ancien libellé absent de l'interface")

const vendorDetail = readProjectFile("app/_components/vendor/depot-detail.tsx")
expectTrue("fiche vendeur : helper utilisé", vendorDetail.includes("getActiveDepotInfoServices(depot)"))
expectTrue("fiche vendeur : ancienne carte générique supprimée", !vendorDetail.includes('title="Échange"'))
expectTrue("fiche vendeur : ancienne carte vente générique supprimée", !vendorDetail.includes('title="Vente de gaz"'))
expectTrue("fiche vendeur : plus de carte désactivée rendue", !vendorDetail.includes('"Désactivé"'))

const publicDetail = readProjectFile("app/disponibilite/[id]/components/disponibilite-detail.tsx")
expectTrue("fiche publique : helper utilisé", publicDetail.includes("getActiveDepotInfoServices(point)"))
expectTrue("fiche publique : badge générique supprimé", !publicDetail.includes(">Vente de gaz<") && !publicDetail.includes("Vente de gaz"))
expectTrue("fiche publique : tarifs consigne repris dans le type", publicDetail.includes("consigneTarifs?"))
expectTrue("fiche publique : section affichée seulement si service actif", publicDetail.includes("infoServices.length > 0"))

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
