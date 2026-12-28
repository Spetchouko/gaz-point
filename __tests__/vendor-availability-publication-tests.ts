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

function expectFalse(name: string, value: boolean) {
  expectEq(name, value, false)
}

function readProjectFile(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8")
}

function countOccurrences(content: string, needle: string): number {
  return content.split(needle).length - 1
}

console.log("\n1. Publication automatique des disponibilités côté vendeur")

const createApi = readProjectFile("app/api/disponibilite/mine/route.ts")
expectTrue("création importe getProUser", createApi.includes("import { getProUser }"))
expectTrue("création importe hasVendorAccess", createApi.includes("import { hasVendorAccess }"))
expectTrue("création garde hasVendorAccess avant écriture", countOccurrences(createApi, "hasVendorAccess") >= 1)
expectTrue("création invalide le cache après écriture", createApi.includes("invalidateOnAvailabilityChange"))
expectTrue("statut par défaut disponible", createApi.includes('(body?.status ?? "disponible")'))

console.log("\n2. Pas de validation manuelle supplémentaire pour chaque disponibilité")

expectTrue(
  "aucune colonne de statut d'approbation admin sur disponibilite à la création",
  !createApi.includes("approval_status") && !createApi.includes("validation_admin")
)

console.log("\n3. Modifications et suppressions immédiatement répercutées (invalidation cache)")

const patchApi = readProjectFile("app/api/disponibilite/[id]/route.ts")
expectTrue("PATCH invalide le cache après modification", patchApi.includes("invalidateOnAvailabilityChange"))

const statusApi = readProjectFile("app/api/disponibilite/[id]/status/route.ts")
expectTrue("PATCH statut invalide le cache après changement", statusApi.includes("invalidateOnAvailabilityChange"))

const deleteApi = readProjectFile("app/api/disponibilite/mine/bulk-delete/route.ts")
expectTrue(
  "suppression en masse invalide le cache via deleteVendorAvailabilities",
  deleteApi.includes("deleteVendorAvailabilities")
)

const deleteRules = readProjectFile("lib/vendor-availability-delete.ts")
expectTrue(
  "suppression unitaire appelle invalidateOnAvailabilityChange",
  deleteRules.includes("invalidateOnAvailabilityChange")
)

console.log("\n4. Contrôles d'autorisation conservés côté serveur (création)")

expectTrue(
  "création vérifie rôle vendor",
  createApi.includes('if (role !== "vendor")')
)
expectTrue(
  "création vérifie appartenance du point de vente",
  createApi.includes("point.vendorId !== user.id")
)

console.log("\n5. Recherche publique filtre par vendeurs éligibles uniquement")

const publicSearch = readProjectFile("app/api/recherche-publique/route.ts")
expectTrue(
  "recherche publique importe getActiveVendorIds",
  publicSearch.includes('import { getActiveVendorIds } from "@/lib/vendor-access"')
)
expectTrue(
  "recherche publique appelle getActiveVendorIds",
  publicSearch.includes("const activeVendorIds = await getActiveVendorIds()")
)
expectTrue(
  "recherche publique filtre par inArray(disponibilite.vendorId",
  publicSearch.includes("inArray(disponibilite.vendorId, [...activeVendorIds])")
)
expectTrue(
  "recherche publique retourne vide si aucun vendeur éligible",
  publicSearch.includes("sql`1 = 0`")
)
expectTrue(
  "recherche publique sélectionne vendorId",
  publicSearch.includes("vendorId: disponibilite.vendorId")
)

console.log("\n6. Vendeurs suspendus ou sans abonnement exclus de la recherche publique")

const vendorAccess = readProjectFile("lib/vendor-access.ts")
expectTrue(
  "getActiveVendorIds est exporté",
  vendorAccess.includes("export async function getActiveVendorIds")
)
expectTrue(
  "getActiveVendorIds vérifie abonnement actif et période non expirée",
  vendorAccess.includes('eq(vendorSubscription.status, "active")') &&
    vendorAccess.includes("gt(vendorSubscription.currentPeriodEnd, now)")
)
expectTrue(
  "getActiveVendorIds vérifie accès promotionnel actif",
  vendorAccess.includes('eq(vendorPromoAccess.status, "active")') &&
    vendorAccess.includes("gt(vendorPromoAccess.periodEnd, now)")
)
expectTrue(
  "getActiveVendorIds vérifie compte utilisateur actif (non suspendu)",
  vendorAccess.includes("eq(user.isActive, true)")
)
expectTrue(
  "getActiveVendorIds restreint au rôle vendor",
  vendorAccess.includes('eq(user.role, "vendor")')
)

console.log("\n7. Disponibilités existantes prises en compte sans publication accidentelle")

// Le filtre par statut "disponible" existe déjà dans la recherche publique
expectTrue(
  "recherche publique filtre par status disponible",
  publicSearch.includes('eq(disponibilite.status, "disponible")')
)
// Le filtre non expiré existe déjà
expectTrue(
  "recherche publique filtre les non expirés",
  publicSearch.includes("gt(disponibilite.expiresAt, new Date())")
)
// Le point de vente actif est déjà filtré
expectTrue(
  "recherche publique filtre par point de vente actif",
  publicSearch.includes('eq(pointDeVente.isActive, true)')
)

console.log("\n8. Invalidation cache centralisée côté serveur")

const serverCache = readProjectFile("lib/server-cache.ts")
expectTrue(
  "invalidateOnAvailabilityChange existe",
  serverCache.includes("export async function invalidateOnAvailabilityChange")
)
expectTrue(
  "invalide par tag availabilities",
  serverCache.includes("invalidateByTag(cacheTags.availabilities)")
)
expectTrue(
  "invalide par tag admin",
  serverCache.includes("invalidateByTag(cacheTags.admin)")
)

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)