import {
  INITIAL_SERVICE_BRANDS,
  INITIAL_SERVICE_FORMATS,
  MIN_DELIVERY_FEE_FCFA,
  cleanServiceCatalogName,
  findServiceCatalogValue,
  mergeServiceCatalogValues,
  parseDeliveryFee,
  parseServiceCatalogEntry,
  serviceCatalogKey,
} from "@/lib/vendor-service-catalog"
import { validateDepotTarifs } from "@/lib/depot-tarifs"
import { depotTarifKey } from "@/lib/vendor-tarif-form"
import {
  defaultDepotFormValues,
  depotFormSchema,
  mapFormToDepot,
} from "@/lib/depot-form-schema"
import { readFileSync } from "node:fs"
import path from "node:path"

function readProjectFile(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8")
}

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

console.log("\n1. Catalogue initial — marques officielles et grammages imposés")

expectEq(
  "marques initiales exactes (10)",
  INITIAL_SERVICE_BRANDS.join("|"),
  "Tradex Gaz|SCTM Gaz|TotalEnergies|Bocom|Green Oil|AfriGaz|Neptune Gaz|Ola Gaz|MRS|PleinGaz",
)
expectEq(
  "grammages initiaux exacts (7)",
  INITIAL_SERVICE_FORMATS.join("|"),
  "6 kg|12,5 kg|15 kg|25 kg|32 kg|35 kg|50 kg",
)

console.log("\n2. Normalisation anti-doublon (casse et espaces ignorés)")

expectEq("clé catalogue : casse ignorée", serviceCatalogKey("  BOCOM  "), "bocom")
expectEq("clé catalogue : espaces internes réduits", serviceCatalogKey("Tradex   Gaz"), "tradex gaz")
expectEq("nom affichable : casse conservée", cleanServiceCatalogName("  bOcOm  Gaz "), "bOcOm Gaz")
expectEq(
  "fusion : doublon casse/espaces supprimé, première forme conservée",
  mergeServiceCatalogValues(["Bocom", "  BOCOM "], ["bocom", "Sahel Gaz"]).join("|"),
  "Bocom|Sahel Gaz",
)
expectEq(
  "fusion : valeurs vides ignorées",
  mergeServiceCatalogValues(["", "   ", "MRS"]).join("|"),
  "MRS",
)
expectEq(
  "recherche canonique : retrouve la valeur existante",
  findServiceCatalogValue(INITIAL_SERVICE_BRANDS, "  bocom "),
  "Bocom",
)
expectEq(
  "recherche canonique : absente => null",
  findServiceCatalogValue(INITIAL_SERVICE_BRANDS, "Sahel Gaz"),
  null,
)
expectEq(
  "saisie valide : nom nettoyé et clé normalisée",
  JSON.stringify(parseServiceCatalogEntry("  Sahel   Gaz ", "brand")),
  JSON.stringify({ name: "Sahel Gaz", key: "sahel gaz" }),
)
expectEq("saisie vide refusée", parseServiceCatalogEntry("   ", "brand"), null)
expectEq("saisie non textuelle refusée", parseServiceCatalogEntry(42, "format"), null)
expectEq(
  "grammage trop long refusé",
  parseServiceCatalogEntry("x".repeat(31), "format"),
  null,
)
expectEq(
  "clé tarif : casse et espaces ignorés",
  depotTarifKey(" Bocom ", " 12,5  kg "),
  depotTarifKey("bocom", "12,5 kg"),
)

console.log("\n3. Livraison — minimum 500 FCFA")

expectEq("minimum exporté = 500 FCFA", MIN_DELIVERY_FEE_FCFA, 500)
expectEq("499 FCFA refusé", parseDeliveryFee(499), null)
expectEq("500 FCFA accepté", parseDeliveryFee(500), 500)
expectEq("1000 FCFA (chaîne) accepté", parseDeliveryFee("1000"), 1000)
expectEq("montant avec espaces accepté", parseDeliveryFee("1 500"), 1500)
expectEq("0 FCFA refusé quand activée", parseDeliveryFee(0), null)
expectEq("vide refusé", parseDeliveryFee(""), null)
expectEq("décimal refusé", parseDeliveryFee("500,5"), null)
expectEq("texte refusé", parseDeliveryFee("abc"), null)

console.log("\n4. Validation serveur des tarifs (doublons refusés)")

const okTarifs = validateDepotTarifs(
  [
    { brand: "Bocom", format: "12,5 kg", price: 2000 },
    { brand: "Tradex Gaz", format: "6 kg", price: 1500 },
  ],
  "d'échange",
)
expectEq("deux tarifs distincts acceptés", okTarifs.ok, true)

const dupTarifs = validateDepotTarifs(
  [
    { brand: "Bocom", format: "12,5 kg", price: 2000 },
    { brand: " bocom ", format: "12,5 kg", price: 2500 },
  ],
  "d'échange",
)
expectEq("doublon marque+grammage refusé", dupTarifs.ok, false)

const incompleteTarifs = validateDepotTarifs(
  [{ brand: "", format: "12,5 kg", price: 2000 }],
  "d'échange",
)
expectEq("tarif incomplet refusé", incompleteTarifs.ok, false)

const badPriceTarifs = validateDepotTarifs(
  [{ brand: "Bocom", format: "12,5 kg", price: -100 }],
  "d'échange",
)
expectEq("prix négatif refusé", badPriceTarifs.ok, false)

const absentTarifs = validateDepotTarifs(undefined, "d'échange")
expectEq("liste absente : neutre (aucun tarif touché)", absentTarifs.ok, true)

console.log("\n5. Schéma du formulaire point de vente (« Mes services »)")

const baseValues = {
  ...defaultDepotFormValues,
  name: "Dépôt Central",
  district: "Douala",
  address: "12 rue de la Paix",
  brands: ["Bocom"],
  formats: ["12,5 kg"],
}

const valid = depotFormSchema.safeParse({
  ...baseValues,
  deliveryEnabled: true,
  deliveryFee: "499",
})
expectEq("formulaire : livraison < 500 FCFA refusée", valid.success, false)

const validOk = depotFormSchema.safeParse({
  ...baseValues,
  deliveryEnabled: true,
  deliveryFee: "500",
  deliveryDescription: "Zones : Bonanjo, Akwa. Délai 24 h.",
  exchangeEnabled: true,
  exchangeTarifs: [{ brand: "Bocom", format: "12,5 kg", price: 2000 }],
  gasSaleEnabled: true,
  gasSaleTarifs: [{ brand: "Bocom", format: "12,5 kg", price: 28000 }],
})
expectEq("formulaire : configuration complète acceptée", validOk.success, true)

const disabledOk = depotFormSchema.safeParse({
  ...baseValues,
  deliveryEnabled: false,
  deliveryFee: "0",
})
expectEq("formulaire : livraison désactivée, tarif libre accepté", disabledOk.success, true)

const dupForm = depotFormSchema.safeParse({
  ...baseValues,
  exchangeTarifs: [
    { brand: "Bocom", format: "12,5 kg", price: 2000 },
    { brand: "BOCOM", format: "12,5 kg", price: 2100 },
  ],
})
expectEq("formulaire : doublon de tarif d'échange refusé", dupForm.success, false)

console.log("\n6. Mapping formulaire -> API (conservation si désactivé)")

const mapped = mapFormToDepot({
  ...baseValues,
  deliveryEnabled: false,
  deliveryFee: "800",
  deliveryDescription: "  Livraison sous 48 h  ",
  exchangeEnabled: false,
  exchangeTarifs: [{ brand: "Bocom", format: "12,5 kg", price: 2000 }],
  gasSaleEnabled: false,
  gasSaleTarifs: [],
})
expectEq("mapping : frais livraison conservé si désactivée", mapped.deliveryFee, 800)
expectEq("mapping : description nettoyée", mapped.deliveryDescription, "Livraison sous 48 h")
expectEq("mapping : tarifs d'échange conservés si désactivé", mapped.exchangeTarifs.length, 1)
expectEq("mapping : alias consigne transmis", mapped.consigneTarifs.length, 1)
expectTrue("mapping : consigne suit le toggle échange", mapped.consigneEnabled === mapped.exchangeEnabled)

const mappedEmptyDesc = mapFormToDepot({
  ...baseValues,
  deliveryDescription: "   ",
})
expectEq("mapping : description vide => null", mappedEmptyDesc.deliveryDescription, null)

console.log("\n7. Garde-fous serveur — catalogue, validation avant écriture, présentation publique")

const catalogRoute = readProjectFile("app/api/depot/catalog/route.ts")
expectTrue("catalogue : authentification vendeur", catalogRoute.includes("getProUser()"))
expectTrue("catalogue : rôle vendeur exigé", catalogRoute.includes('auth.role !== "vendor"'))
expectTrue("catalogue : accès dashboard exigé", catalogRoute.includes("hasVendorAccess(auth.user.id)"))
expectTrue("catalogue : création déléguée au service durable", catalogRoute.includes("createServiceCatalogEntry"))

const servicesRoute = readProjectFile("app/api/depot/[id]/services/route.ts")
expectTrue(
  "services : tarifs validés avant l'écriture du point",
  servicesRoute.indexOf("validateDepotTarifs(exchangeTarifsInput") <
    servicesRoute.indexOf(".update(pointDeVente)"),
)
expectTrue("services : ownership vendeur", servicesRoute.includes("vendorOwnsDepot(point, user.id)"))
expectTrue("services : livraison ≥ 500 FCFA côté serveur", servicesRoute.includes("parseDeliveryFee(deliveryFee)"))

const depotPatchRoute = readProjectFile("app/api/depot/[id]/route.ts")
expectTrue("PATCH dépôt : ownership vendeur", depotPatchRoute.includes("vendorOwnsDepot(point, user.id)"))
expectTrue("PATCH dépôt : livraison ≥ 500 FCFA côté serveur", depotPatchRoute.includes("parseDeliveryFee(finalDeliveryFee)"))

const publicDetailRoute = readProjectFile("app/api/disponibilite/[id]/route.ts")
expectTrue(
  "fiche publique : tarifs masqués si service désactivé",
  publicDetailRoute.includes("exchangeServiceEnabled"),
)
expectTrue(
  "fiche publique : description livraison seulement si activée",
  publicDetailRoute.includes("deliveryDescription: dispo.pointDeliveryEnabled"),
)

const servicesSection = readProjectFile("app/_components/vendor/depot-services-section.tsx")
expectTrue(
  "section services : Select toujours contrôlés (pas de bascule undefined -> valeur)",
  !servicesSection.includes("|| undefined") &&
    servicesSection.includes("proposition.brand || null") &&
    servicesSection.includes("proposition.format || null"),
)

const servicesManager = readProjectFile("app/_components/vendor/vendor-services-manager.tsx")
expectTrue(
  "page services : section partagée « Mes services » réutilisée",
  servicesManager.includes("DepotServicesSection"),
)
expectTrue(
  "page services : première ligne supprimable (plus de garde index <= 0)",
  !servicesManager.includes("index <= 0"),
)

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
