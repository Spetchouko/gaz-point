import {
  buildTarifPayload,
  depotTarifKey,
  emptyProposition,
  initPropositions,
  newPropositionKey,
  normalizePriceInput,
  propositionValuesSignature,
  reconcilePropositionIds,
} from "@/lib/vendor-tarif-form"
import {
  parseDepotTarif,
  parseDepotTarifs,
  planDepotTarifSync,
  statsOfPlan,
  validateDepotTarifs,
} from "@/lib/depot-tarifs"
import type { VendorDepotTarifDto } from "@/lib/vendor-dashboard"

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

function expectDeep(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name} — got ${a} / want ${e}`)
  }
}

console.log("1. Clé d'unicité et prix saisis")

expectEq(
  "clé insensible à la casse et aux espaces",
  depotTarifKey("  Bocom ", "12,5 KG"),
  depotTarifKey("bocom", "12,5 kg"),
)
expectEq("prix libre pendant la frappe (virgule)", normalizePriceInput("12,5"), null)
expectEq("prix entier avec virgule décimale invalide", normalizePriceInput("2 000,5"), null)
expectEq("prix entier accepté", normalizePriceInput("2000"), 2000)
expectEq("prix avec espaces accepté", normalizePriceInput("2 000"), 2000)
expectEq("prix vide refusé", normalizePriceInput(""), null)
expectEq("prix négatif refusé", normalizePriceInput("-5"), null)
expectEq("prix non numérique refusé", normalizePriceInput("abc"), null)
expectEq("prix > 10M refusé", normalizePriceInput("10000001"), null)

console.log("2. Propositions : init, clés stables, brouillon")

const tarifsDto: VendorDepotTarifDto[] = [
  { id: "t1", brand: "Bocom", format: "12,5 kg", price: 2000, isActive: true },
  { id: "t2", brand: "Camgaz", format: "6 kg", price: 1500, isActive: false },
]
const init = initPropositions(tarifsDto)
expectEq("deux propositions initialisées", init.length, 2)
expectEq("prix converti en chaîne", init[0].price, "2000")
expectEq("id repris", init[0].id, "t1")
expectEq("tarif masqué conservé masqué", init[1].isActive, false)
expectEq(
  "init sans tarif : une proposition vide",
  initPropositions([]).length,
  1,
)
expectEq(
  "init null : une proposition vide",
  initPropositions(null).length,
  1,
)

const keyA = newPropositionKey()
const keyB = newPropositionKey()
expectEq("clés de propositions uniques", keyA !== keyB, true)

const withDraft = [...init, emptyProposition()]
expectEq("brouillon vide ajouté", withDraft.length, 3)
expectEq(
  "brouillon non compté dans le payload",
  buildTarifPayload(withDraft, "d'échange").ok &&
    (buildTarifPayload(withDraft, "d'échange") as { tarifs: unknown[] }).tarifs.length,
  2,
)

console.log("3. Payload : validation à la sauvegarde seulement")

const partial = [
  { key: "k1", brand: "Bocom", format: "", price: "2000", isActive: true },
]
const partialResult = buildTarifPayload(partial, "d'échange")
expectEq("proposition partielle bloquée", partialResult.ok, false)
expectEq(
  "kind incomplete",
  partialResult.ok === false && partialResult.kind,
  "incomplete",
)

const badPrice = [
  { key: "k1", brand: "Bocom", format: "12,5 kg", price: "12,5", isActive: true },
]
const badPriceResult = buildTarifPayload(badPrice, "d'échange")
expectEq("prix décimal bloqué", badPriceResult.ok, false)
expectEq(
  "kind price",
  badPriceResult.ok === false && badPriceResult.kind,
  "price",
)

const dup = [
  { key: "k1", brand: "Bocom", format: "12,5 kg", price: "2000", isActive: true },
  { key: "k2", brand: "bocom", format: "12,5 KG", price: "2100", isActive: true },
]
const dupResult = buildTarifPayload(dup, "d'échange")
expectEq("doublon bloqué", dupResult.ok, false)
expectEq(
  "kind duplicate",
  dupResult.ok === false && dupResult.kind,
  "duplicate",
)

const okResult = buildTarifPayload(
  [
    { key: "k1", brand: " Bocom ", format: "12,5 kg", price: "2000", isActive: false },
    { key: "k2", brand: "", format: "", price: "", isActive: true },
  ],
  "d'échange",
)
expectEq("payload valide", okResult.ok, true)
if (okResult.ok) {
  expectEq("marque trimée", okResult.tarifs[0].brand, "Bocom")
  expectEq("prix converti en nombre", okResult.tarifs[0].price, 2000)
  expectEq("isActive transmis", okResult.tarifs[0].isActive, false)
  expectEq("brouillon ignoré", okResult.tarifs.length, 1)
}

console.log("4. Réconciliation après sauvegarde (sans écraser la saisie)")

const local = [
  { key: "k1", id: undefined as string | undefined, brand: "Bocom", format: "12,5 kg", price: "2500", isActive: false },
  { key: "k2", id: undefined as string | undefined, brand: "Camgaz", format: "6 kg", price: "", isActive: true },
]
const reconciled = reconcilePropositionIds(local, [
  { id: "srv-1", brand: "Bocom", format: "12,5 kg", price: 2000, isActive: true },
])
expectEq("id adopté depuis le serveur", reconciled[0].id, "srv-1")
expectEq("prix local conservé (non écrasé)", reconciled[0].price, "2500")
expectEq("isActive local conservé (non réactivé)", reconciled[0].isActive, false)
expectEq("ligne sans correspondance inchangée", reconciled[1].id, undefined)

const sigA = propositionValuesSignature(local)
const sigB = propositionValuesSignature(
  local.map((row) => ({ ...row, price: "2600" })),
)
expectEq("signature sensible au prix", sigA !== sigB, true)
expectEq(
  "signature insensible à la clé locale",
  propositionValuesSignature(local) ===
    propositionValuesSignature(local.map((row) => ({ ...row, key: "autre" }))),
  true,
)

console.log("5. Validation serveur (validateDepotTarifs)")

expectEq(
  "liste absente acceptée (pas de masquage forcé)",
  validateDepotTarifs(undefined, "d'échange").ok,
  true,
)
expectEq(
  "liste non-tableau refusée",
  validateDepotTarifs("nope", "d'échange").ok,
  false,
)
expectEq(
  "entrée invalide refusée (pas d'ignore silencieux)",
  validateDepotTarifs([{ brand: "Bocom", format: "", price: 100 }], "d'échange").ok,
  false,
)
expectEq(
  "parse silencieux : entrée invalide ignorée",
  parseDepotTarifs([{ brand: "Bocom", format: "", price: 100 }, { brand: "Camgaz", format: "6 kg", price: 1500 }]).length,
  1,
)
expectEq(
  "parse déduplique insensible à la casse",
  parseDepotTarifs([
    { brand: "Bocom", format: "12,5 kg", price: 2000 },
    { brand: "bocom", format: "12,5 KG", price: 2100 },
  ]).length,
  1,
)
expectEq("parse tarif sans marque", parseDepotTarif({ brand: "", format: "6 kg", price: 1 }), null)
expectEq("parse tarif prix négatif", parseDepotTarif({ brand: "X", format: "6 kg", price: -1 }), null)
expectEq(
  "parse isActive non-booléen ignoré",
  parseDepotTarif({ brand: "X", format: "6 kg", price: 1, isActive: "yes" })?.isActive,
  undefined,
)
expectEq(
  "parse isActive absent = undefined (ne change pas l'état)",
  parseDepotTarif({ brand: "X", format: "6 kg", price: 1 })?.isActive,
  undefined,
)

console.log("6. planDepotTarifSync : mise à jour ciblée, aucun delete")

let seq = 0
const newId = () => `new-${(seq += 1)}`

// Cas A : mise à jour du prix d'une ligne existante
const existingA = [
  { id: "e1", brand: "Bocom", format: "12,5 kg", price: 2000, isActive: true },
]
const planA = planDepotTarifSync(
  existingA,
  [{ id: "e1", brand: "Bocom", format: "12,5 kg", price: 2500, isActive: true }],
  newId,
)
expectDeep("A : une mise à jour, aucun insert, aucun hide", {
  updates: planA.updates.length,
  inserts: planA.inserts.length,
  hides: planA.hides.length,
}, { updates: 1, inserts: 0, hides: 0 })
expectEq("A : id de la ligne mise à jour", planA.updates[0]?.id, "e1")

// Cas B : réactivation d'un tarif masqué sans doublon
const existingB = [
  { id: "e1", brand: "Bocom", format: "12,5 kg", price: 2000, isActive: false },
]
const planB = planDepotTarifSync(
  existingB,
  [{ brand: "Bocom", format: "12,5 kg", price: 2000, isActive: true }],
  newId,
)
expectEq("B : réactivation = update, pas d'insert", planB.updates.length, 1)
expectEq("B : aucun insert (pas de doublon)", planB.inserts.length, 0)
expectEq("B : isActive passé à true", planB.updates[0]?.isActive, true)

// Cas C : proposition retirée de la liste => masquée, jamais supprimée
const existingC = [
  { id: "e1", brand: "Bocom", format: "12,5 kg", price: 2000, isActive: true },
  { id: "e2", brand: "Camgaz", format: "6 kg", price: 1500, isActive: true },
]
const planC = planDepotTarifSync(
  existingC,
  [{ id: "e2", brand: "Camgaz", format: "6 kg", price: 1500, isActive: true }],
  newId,
)
expectDeep("C : la ligne absente est masquée", planC.hides, ["e1"])
expectEq(
  "C : ni insert ni suppression — seule la ligne absente est masquée",
  planC.updates.length + planC.inserts.length,
  0,
)

// Cas D : déjà masquée puis retirée à nouveau => rien à faire
const existingD = [
  { id: "e1", brand: "Bocom", format: "12,5 kg", price: 2000, isActive: false },
]
const planD = planDepotTarifSync(existingD, [], newId)
expectEq("D : déjà masquée, pas de nouveau hide", planD.hides.length, 0)

// Cas E : nouvelle proposition => insert avec id généré
const planE = planDepotTarifSync(
  [],
  [{ brand: "Bocom", format: "12,5 kg", price: 2000, isActive: true }],
  newId,
)
expectEq("E : un insert", planE.inserts.length, 1)
expectEq("E : id généré", planE.inserts[0]?.id, "new-1")

// Cas F : changement de marque/grammage d'une ligne existante (par id)
const existingF = [
  { id: "e1", brand: "Bocom", format: "12,5 kg", price: 2000, isActive: true },
  { id: "e2", brand: "Total", format: "6 kg", price: 1500, isActive: true },
]
const planF = planDepotTarifSync(
  existingF,
  [
    { id: "e1", brand: "Total", format: "6 kg", price: 2000, isActive: true },
    { id: "e2", brand: "Bocom", format: "12,5 kg", price: 1500, isActive: true },
  ],
  newId,
)
expectEq("F : deux mises à jour (pas d'insert en dépit du swap)", planF.updates.length, 2)
expectEq("F : aucun insert", planF.inserts.length, 0)
expectEq("F : aucun hide", planF.hides.length, 0)

// Cas G : isActive absent => état existant conservé
const existingG = [
  { id: "e1", brand: "Bocom", format: "12,5 kg", price: 2000, isActive: false },
]
const planG = planDepotTarifSync(
  existingG,
  [{ id: "e1", brand: "Bocom", format: "12,5 kg", price: 2000 }],
  newId,
)
expectEq(
  "G : isActive absent = aucune modification",
  planG.updates.length + planG.inserts.length + planG.hides.length,
  0,
)

// Cas H : le plan ne contient jamais d'opération de suppression
expectEq(
  "H : type du plan sans clé de suppression",
  Object.keys(planA).sort().join(","),
  "hides,inserts,updates",
)

const stats = statsOfPlan(planC, existingC.length)
expectDeep("stats du plan C", stats, { created: 0, updated: 0, hidden: 1, unchanged: 1 })

console.log("")

if (failures.length > 0) {
  console.error(`${failures.length} échec(s):`)
  for (const name of failures) console.error(`  - ${name}`)
  process.exit(1)
}
console.log(`${pass} tests passed.`)
