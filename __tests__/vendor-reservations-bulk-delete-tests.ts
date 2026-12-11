import { readFileSync } from "node:fs"
import path from "node:path"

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

console.log("\n1. Dashboard vendeur : une seule requête en masse, jamais de boucle DELETE séquentielle")

const component = readProjectFile("app/_components/vendor/vendor-reservations-dashboard.tsx")
const bulkStart = component.indexOf("const confirmBulkDeleteAction")
const bulkEnd = component.indexOf("const resetVerifyState", bulkStart)
const bulkBlock = bulkStart >= 0 && bulkEnd > bulkStart ? component.slice(bulkStart, bulkEnd) : ""

expectTrue("bloc confirmBulkDeleteAction trouvé", bulkBlock.length > 0)
expectTrue(
  "un seul POST /api/reservation/bulk-delete",
  bulkBlock.includes('"/api/reservation/bulk-delete"') && bulkBlock.includes('method: "POST"'),
)
expectTrue("périmètre vendeur explicite (scope vendor)", bulkBlock.includes('scope: "vendor"'))
expectTrue(
  "plus aucune boucle séquentielle de DELETE unitaires",
  !bulkBlock.includes("for (const id of ids)") && !bulkBlock.includes("`/api/reservation/${id}`"),
)
expectTrue(
  "aucun rejet non géré : erreur affichée en toast",
  /catch \(/.test(bulkBlock) && bulkBlock.includes("toast.error"),
)
expectTrue(
  "délai client étendu pour l'opération en masse",
  bulkBlock.includes("timeoutMs: 30_000"),
)
expectTrue(
  "réconciliation UI sur les ids réellement supprimés renvoyés par le serveur",
  bulkBlock.includes("deletedIds"),
)
expectTrue(
  "ids déjà supprimés signalés sans erreur (toast info)",
  bulkBlock.includes("déjà été supprimées"),
)

console.log("\n2. Route bulk-delete : périmètre vendeur propre, client inchangé")

const route = readProjectFile("app/api/reservation/bulk-delete/route.ts")

expectTrue("scope vendeur reconnu", route.includes('"vendor"') && route.includes("isVendorScope"))
expectTrue(
  "vendeur limité à ses propres réservations (vendorId)",
  route.includes("eq(reservation.vendorId, userId)"),
)
expectTrue(
  "client toujours limité à ses propres réservations (userId)",
  route.includes("eq(reservation.userId, userId)"),
)
expectTrue(
  "statuts éligibles client conservés (confirmed/cancelled/expired)",
  route.includes('["confirmed", "cancelled", "expired"]'),
)
expectTrue(
  "stock libéré de façon groupée par disponibilité",
  route.includes("releaseReservedStock") && route.includes("Promise.all"),
)
expectTrue(
  "suppression en une seule instruction DELETE ... IN",
  route.includes(".delete(reservation)") && route.includes("inArray(reservation.id"),
)
expectTrue(
  "ids réellement supprimés renvoyés au client (deletedIds)",
  route.includes("deletedIds"),
)
expectTrue(
  "invalidation des caches vendeur après suppression en masse",
  route.includes("invalidateOnAvailabilityChange"),
)

console.log("\n3. Contrat client existant préservé")

expectTrue("mode all toujours supporté", route.includes("body.all === true"))
expectTrue("auth requise (401 sans session)", route.includes('status: 401'))
expectTrue("réponse compte + message conservée", route.includes("count: deleted.length") || route.includes("count: idsToDelete.length"))
expectTrue(
  "jamais de 404 « Réservation introuvable » : ids inconnus ou déjà supprimés = count 0",
  !route.includes("Réservation introuvable") && route.includes("deletedIds: []"),
)

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
