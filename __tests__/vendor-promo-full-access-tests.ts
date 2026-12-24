import { readFileSync } from "node:fs"
import path from "node:path"
import { resolveVendorSubscriptionDisplay } from "@/lib/vendor-subscription-display"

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

function countOccurrences(content: string, needle: string): number {
  return content.split(needle).length - 1
}

const DAY_MS = 1000 * 60 * 60 * 24
const NOW = new Date("2026-06-15T10:00:00.000Z")
const daysFromNow = (days: number) => new Date(NOW.getTime() + days * DAY_MS)
const paidActive = {
  status: "active",
  currentPeriodStart: daysFromNow(-10),
  currentPeriodEnd: daysFromNow(20),
  lastPaymentAt: daysFromNow(-10),
}
const promoActive = {
  status: "active",
  periodStart: daysFromNow(-5),
  periodEnd: daysFromNow(25),
}

console.log("\n1. Résolution centrale : payant actif et promo actif donnent exactement les mêmes droits")

const paidDisplay = resolveVendorSubscriptionDisplay({ subscription: paidActive, promos: [], now: NOW })
const promoDisplay = resolveVendorSubscriptionDisplay({ subscription: null, promos: [promoActive], now: NOW })

expectEq("payant actif : kind paid_active", paidDisplay.kind, "paid_active")
expectEq("promo actif : kind promo_active", promoDisplay.kind, "promo_active")
expectEq("payant actif : hasAccess", paidDisplay.hasAccess, true)
expectEq("promo actif : hasAccess identique au payant", promoDisplay.hasAccess, paidDisplay.hasAccess)
expectEq("promo actif : source promo", promoDisplay.accessSource, "promo")

console.log("\n2. Les cinq situations restent distinctes et fermées quand il le faut")

expectEq(
  "payant expiré : pas d'accès",
  resolveVendorSubscriptionDisplay({
    subscription: { ...paidActive, currentPeriodEnd: daysFromNow(-1) },
    promos: [],
    now: NOW,
  }).hasAccess,
  false,
)
expectEq(
  "promo expirée : pas d'accès, jamais prolongée",
  resolveVendorSubscriptionDisplay({
    subscription: null,
    promos: [{ ...promoActive, periodEnd: daysFromNow(-1) }],
    now: NOW,
  }).hasAccess,
  false,
)
expectEq(
  "promo programmée dans le futur : pas encore d'accès",
  resolveVendorSubscriptionDisplay({
    subscription: null,
    promos: [{ ...promoActive, periodStart: daysFromNow(3), periodEnd: daysFromNow(30) }],
    now: NOW,
  }).hasAccess,
  false,
)
expectEq(
  "ni payant ni promo : aucun accès",
  resolveVendorSubscriptionDisplay({ subscription: null, promos: [], now: NOW }).hasAccess,
  false,
)
expectEq(
  "payant expiré + promo active : la promo débloque",
  resolveVendorSubscriptionDisplay({
    subscription: { ...paidActive, currentPeriodEnd: daysFromNow(-1) },
    promos: [promoActive],
    now: NOW,
  }).hasAccess,
  true,
)

console.log("\n3. Layouts vendeur : une seule dérivation centrale des props du shell, dépôt inclus")

const vendorAccessLib = readProjectFile("lib/vendor-access.ts")
expectTrue("helper central de props shell exporté", vendorAccessLib.includes("export async function getVendorShellAccessProps"))
expectTrue("helper dérive de display.kind (paid_active et promo_active)", vendorAccessLib.includes('"paid_active"') && vendorAccessLib.includes('"promo_active"'))

const depotLayout = readProjectFile("app/dashboard/depot/layout.tsx")
expectTrue("layout dépôt rend le DashboardShell vendeur", depotLayout.includes("DashboardShell") && depotLayout.includes('role="vendor"'))
expectTrue("layout dépôt utilise le helper central", depotLayout.includes("getVendorShellAccessProps"))
expectTrue("layout dépôt garde requireVendor", depotLayout.includes("requireVendor"))

const vendeurLayout = readProjectFile("app/dashboard/vendeur/layout.tsx")
expectTrue("layout vendeur utilise le helper central", vendeurLayout.includes("getVendorShellAccessProps"))

// Le dossier existant sur disque est littéralement « (vendor » / « ) » :
// le chemin Linux doit donc contenir les deux segments séparés.
const vendorGroupLayout = readProjectFile("app/dashboard/(vendor/)/layout.tsx")
expectTrue("layout groupe (vendor) utilise le helper central", vendorGroupLayout.includes("getVendorShellAccessProps"))

const avisLayout = readProjectFile("app/dashboard/avis/layout.tsx")
expectTrue("layout avis utilise le helper central pour les vendeurs", avisLayout.includes("getVendorShellAccessProps"))

console.log("\n4. Layout racine dashboard : le dépôt a sa coquille dédiée, plus de shell client sans droits")

const rootLayout = readProjectFile("app/dashboard/layout.tsx")
const dedicatedStart = rootLayout.indexOf("hasDedicatedShell")
const dedicatedBlock = rootLayout.slice(dedicatedStart, rootLayout.indexOf(";", dedicatedStart))
expectTrue("dépôt dans hasDedicatedShell", dedicatedBlock.includes('"/dashboard/depot"'))
const usesVendorStart = rootLayout.indexOf("usesVendorShell")
const usesVendorBlock = rootLayout.slice(usesVendorStart, rootLayout.indexOf(";", usesVendorStart))
expectTrue("plus de branche shell client sans accès pour le dépôt", !usesVendorBlock.includes("/dashboard/depot"))

console.log("\n5. Shell : accès résolu dynamiquement, promo égale payant, cadenas uniquement sans accès")

const shell = readProjectFile("app/_components/dashboard/dashboard-shell.tsx")
expectTrue("shell interroge le statut réel via useVendorAccess", shell.includes("useVendorAccess"))
expectTrue("shell dérive un affichage effectif unique", shell.includes("effectiveDisplay"))
expectTrue("verrouillage uniquement si item requis et pas d'accès effectif", shell.includes("item.subscriptionRequired && !hasAccess"))

const hook = readProjectFile("lib/use-vendor-access.ts")
expectTrue("hook accepte une activation explicite (rôle vendeur uniquement)", hook.includes("enabled"))
expectTrue("hook reste en no-store vers le statut serveur", hook.includes('cache: "no-store"'))

console.log("\n6. Proxy : même résolution centrale que les layouts, aucun cache d'accès")

const proxy = readProjectFile("proxy.ts")
expectTrue("proxy utilise resolveVendorSubscriptionDisplay", proxy.includes("resolveVendorSubscriptionDisplay"))
expectTrue("proxy lit l'historique promo récent d'abord (desc)", proxy.includes("desc(vendorPromoAccess.periodEnd)"))
expectTrue("proxy ne met plus l'accès en cache mémoire", !proxy.includes("vendorAccessCache"))
expectTrue("proxy garde les pages de compte hors restriction", proxy.includes("VENDOR_ACCOUNT_PATHS"))

console.log("\n7. APIs vendeur : garde centrale partout où le vendeur agit")

for (const routePath of [
  "app/api/reservation/verify/route.ts",
  "app/api/reservation/collect/route.ts",
  "app/api/reservation/scan/route.ts",
]) {
  const content = readProjectFile(routePath)
  expectTrue(`${routePath} exige hasVendorAccess`, countOccurrences(content, "hasVendorAccess") >= 2)
}

const bulkDelete = readProjectFile("app/api/reservation/bulk-delete/route.ts")
expectTrue("bulk-delete périmètre vendeur exige hasVendorAccess", bulkDelete.includes("hasVendorAccess") && bulkDelete.includes("isVendorScope"))
expectTrue("bulk-delete périmètre client inchangé (userId)", bulkDelete.includes("eq(reservation.userId, userId)"))

const reservationById = readProjectFile("app/api/reservation/[id]/route.ts")
expectTrue(
  "PATCH et DELETE [id] gardent le vendeur par hasVendorAccess (import + 2 gardes)",
  countOccurrences(reservationById, "hasVendorAccess") >= 3,
)

console.log("\n8. Navigation vendeur inchangée : mêmes pages, aucune page promo dédiée")

const nav = readProjectFile("app/_components/dashboard/dashboard-nav.ts")
const vendorNavStart = nav.indexOf("VENDOR_NAV_ITEMS")
const vendorNavBlock = nav.slice(vendorNavStart, nav.indexOf("ADMIN_NAV_GROUPS", vendorNavStart))
for (const href of [
  "/dashboard/depot/points",
  "/dashboard/depot/disponibilites",
  "/dashboard/depot/reservations",
  "/dashboard/depot/services",
]) {
  expectTrue(`nav vendeur conserve ${href}`, vendorNavBlock.includes(href))
}
expectTrue("aucune entrée de navigation promotionnelle vendeur", !vendorNavBlock.includes("promo"))

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
