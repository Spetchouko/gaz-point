import { readFileSync } from "node:fs"
import path from "node:path"
import { buildDepotFormState } from "@/lib/vendor-depot-form-state"
import { vendorOwnsDepot } from "@/lib/vendor-depot-access"
import type { VendorDepotDto } from "@/lib/vendor-dashboard"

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

function readProjectFile(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8")
}

function expectIncludes(name: string, content: string, needle: string) {
  expectEq(name, content.includes(needle), true)
}

function expectNotIncludes(name: string, content: string, needle: string) {
  expectEq(name, content.includes(needle), false)
}

const existingDepot: VendorDepotDto = {
  id: "depot-A",
  name: "Point A",
  district: "Douala",
  address: "12 rue A",
  phone: "+237600000001",
  brands: ["Butagaz", "Totalgaz"],
  formats: ["6kg", "13kg"],
  deliveryEnabled: true,
  deliveryFee: 500,
  deliveryDescription: "Livraison Douala sous 48 h",
  exchangeEnabled: true,
  exchangeFee: 200,
  exchangeBrands: ["Butagaz"],
  exchangeFormats: ["6kg"],
  gasSaleEnabled: false,
  gasSaleFee: null,
  gasSaleBrands: [],
  gasSaleFormats: [],
  consigneEnabled: true,
  consigneFee: 1000,
  consigneBrands: ["Bocom"],
  consigneFormats: ["12,5 kg"],
  consigneTarifs: [{ brand: "Bocom", format: "12,5 kg", price: 2000 }],
  gasSaleTarifs: [{ brand: "Bocom", format: "12,5 kg", price: 28000 }],
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  ratingAverage: null,
  ratingCount: 0,
  badge: "none",
  availableCount: 3,
}

console.log("\n1. État du formulaire — mode explicite")

const createState = buildDepotFormState("create", existingDepot)
expectEq("création : nom vierge", createState.name, "")
expectEq("création : quartier vierge", createState.district, "")
expectEq("création : adresse vierge", createState.address, "")
expectEq("création : téléphone vierge", createState.phone, "")
expectEq("création : aucune marque", createState.brands.length, 0)
expectEq("création : aucun format", createState.formats.length, 0)
expectEq("création : livraison désactivée", createState.deliveryEnabled, false)
expectEq("création : frais livraison vides", createState.deliveryFee, "")
expectEq("création : description livraison vide", createState.deliveryDescription, "")
expectEq("création : échange désactivé", createState.exchangeEnabled, false)
expectEq("création : frais échange vides", createState.exchangeFee, "")
expectEq("création : aucune marque d'échange", createState.exchangeBrands.length, 0)
expectEq("création : aucun format d'échange", createState.exchangeFormats.length, 0)
expectEq("création : vente gaz désactivée", createState.gasSaleEnabled, false)
expectEq("création : frais vente gaz vides", createState.gasSaleFee, "")
expectEq("création : aucune marque gaz", createState.gasSaleBrands.length, 0)
expectEq("création : aucun format gaz", createState.gasSaleFormats.length, 0)
expectEq("création : aucun tarif consigne", createState.consigneTarifs.length, 0)
expectEq("création : aucun tarif gasSale", createState.gasSaleTarifs.length, 0)
expectEq("création sans dépôt : nom vierge", buildDepotFormState("create", null).name, "")

const editState = buildDepotFormState("edit", existingDepot)
expectEq("édition : nom du dépôt sélectionné", editState.name, "Point A")
expectEq("édition : quartier du dépôt sélectionné", editState.district, "Douala")
expectEq("édition : adresse du dépôt sélectionné", editState.address, "12 rue A")
expectEq("édition : téléphone du dépôt sélectionné", editState.phone, "+237600000001")
expectEq("édition : marques du dépôt sélectionné", editState.brands.join(","), "Butagaz,Totalgaz")
expectEq("édition : formats du dépôt sélectionné", editState.formats.join(","), "6kg,13kg")
expectEq("édition : livraison active", editState.deliveryEnabled, true)
expectEq("édition : frais livraison", editState.deliveryFee, "500")
expectEq("édition : description livraison", editState.deliveryDescription, "Livraison Douala sous 48 h")
expectEq("édition : échange actif", editState.exchangeEnabled, true)
expectEq("édition : frais échange", editState.exchangeFee, "200")
expectEq("édition : marques échange", editState.exchangeBrands.join(","), "Butagaz")
expectEq("édition : formats échange", editState.exchangeFormats.join(","), "6kg")
expectEq("édition : vente gaz inactive", editState.gasSaleEnabled, false)
expectEq("édition : frais gaz vides", editState.gasSaleFee, "")
expectEq("édition : tarifs consigne", editState.consigneTarifs.length, 1)
expectEq("édition : tarif consigne brand", editState.consigneTarifs[0].brand, "Bocom")
expectEq("édition : tarif consigne price", editState.consigneTarifs[0].price, "2000")
expectEq("édition : tarifs gasSale", editState.gasSaleTarifs.length, 1)
expectEq("édition : tarif gasSale brand", editState.gasSaleTarifs[0].brand, "Bocom")
expectEq("édition : tarif gasSale price", editState.gasSaleTarifs[0].price, "28000")
expectEq("édition sans dépôt : nom vierge", buildDepotFormState("edit", null).name, "")

const isolatedBrands = buildDepotFormState("edit", existingDepot)
isolatedBrands.brands.push("Extra")
expectEq(
  "édition : tableaux non partagés avec le dépôt source",
  existingDepot.brands.length,
  2
)

console.log("\n2. Ownership serveur")

expectEq("propriétaire reconnu", vendorOwnsDepot({ vendorId: "vendor-1" }, "vendor-1"), true)
expectEq("autre vendeur refusé", vendorOwnsDepot({ vendorId: "vendor-2" }, "vendor-1"), false)
expectEq("ligne absente refusée", vendorOwnsDepot(null, "vendor-1"), false)
expectEq("ligne undefined refusée", vendorOwnsDepot(undefined, "vendor-1"), false)
expectEq("vendorId null refusé", vendorOwnsDepot({ vendorId: null }, "vendor-1"), false)
expectEq("vendorId vide refusé", vendorOwnsDepot({ vendorId: "" }, "vendor-1"), false)

console.log("\n3. Routes et garde-fous de parcours")

const createPage = readProjectFile("app/dashboard/depot/points/nouveau/page.tsx")
expectIncludes("route création : mode create", createPage, 'mode="create"')
expectIncludes("route création : formulaire CRM", createPage, "DepotForm")

const editPage = readProjectFile("app/dashboard/depot/points/[id]/modifier/page.tsx")
expectIncludes("route édition : mode edit", editPage, 'mode="edit"')
expectIncludes("route édition : chargement via API", editPage, "/api/depot/${id}")

const detailPage = readProjectFile("app/dashboard/depot/points/[id]/page.tsx")
expectIncludes("route détail : ownership", detailPage, "vendorOwnsDepot")
expectIncludes("route détail : bouton modifier", readProjectFile("app/_components/vendor/depot-detail.tsx"), "Modifier le point de vente")

const listPage = readProjectFile("app/_components/vendor/depot-list.tsx")
expectIncludes("liste : lien création", listPage, "/dashboard/depot/points/nouveau")
expectIncludes("liste : titre module", listPage, "Mes points de vente")
expectIncludes("liste : confirmation suppression", listPage, "AlertDialog")
expectNotIncludes("liste : plus de query new", listPage, "/dashboard/depot?new=1")
expectNotIncludes("liste : plus de query id", listPage, "/dashboard/depot?id=")

const legacyPage = readProjectFile("app/dashboard/depot/page.tsx")
expectIncludes("legacy : création redirigée", legacyPage, "/dashboard/depot/points/nouveau")
expectIncludes("legacy : liste redirigée", legacyPage, 'redirect("/dashboard/depot/points")')
expectNotIncludes("legacy : plus de formulaire", legacyPage, "VendorDepotManager")

const manager = readProjectFile("app/_components/vendor/vendor-depot-manager.tsx")
expectIncludes("formulaire : prop mode obligatoire", manager, "mode: DepotFormMode")
expectIncludes("formulaire : état construit depuis le mode", manager, "buildDepotFormState(mode, initialDepot)")
expectNotIncludes("formulaire : plus de brouillon onboarding", manager, "onboarding")
expectNotIncludes("formulaire : plus de mode implicite", manager, "isCreation = !initialDepot")

console.log("\n4. API — création indépendante et mutations sécurisées")

const createApi = readProjectFile("app/api/depot/create/route.ts")
expectIncludes("création : INSERT généré par randomUUID", createApi, "const pointId = randomUUID()")
expectIncludes("création : onboarding seulement si premier dépôt", createApi, "if (!existingDepot)")
expectIncludes("création : invalidation cache", createApi, "invalidateOnPointChange(user.id)")
expectNotIncludes("création : plus de limite de dépôt", createApi, "depot limit")

for (const route of [
  "app/api/depot/[id]/route.ts",
  "app/api/depot/[id]/toggle/route.ts",
  "app/api/depot/[id]/services/route.ts",
]) {
  const content = readProjectFile(route)
  expectIncludes(`${route} : ownership`, content, "vendorOwnsDepot(point, user.id)")
  expectIncludes(`${route} : filtre vendeur dans WHERE`, content, "eq(pointDeVente.vendorId, user.id)")
  expectIncludes(`${route} : invalidation cache`, content, "invalidateOnPointChange(user.id)")
}

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
