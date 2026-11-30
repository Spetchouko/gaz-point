import {
  isActiveReservationStatus,
  normalizeAvailabilityIdList,
  planAvailabilityDeletion,
  MAX_VENDOR_AVAILABILITY_DELETE_IDS,
} from "@/lib/vendor-availability-delete-rules"
import { VENDOR_NAV_ITEMS } from "@/app/_components/dashboard/dashboard-nav"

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

expectEq("confirmed est actif", isActiveReservationStatus("confirmed"), true)
expectEq("en_attente est actif", isActiveReservationStatus("en_attente"), true)
expectEq("pending est actif", isActiveReservationStatus("pending"), true)
expectEq("statut inconnu est actif", isActiveReservationStatus("autre"), true)
expectEq("statut absent est actif", isActiveReservationStatus(null), true)
expectEq("collected est terminal", isActiveReservationStatus("collected"), false)
expectEq("cancelled est terminal", isActiveReservationStatus("cancelled"), false)
expectEq("expired est terminal", isActiveReservationStatus("expired"), false)
expectEq("terminee est terminal", isActiveReservationStatus("terminee"), false)

const normalized = normalizeAvailabilityIdList([" a ", "b", "a", " b "])
expectEq("normalisation réussie", normalized.ok, true)
if (normalized.ok) {
  expectEq("ids dédupliqués", normalized.ids.join(","), "a,b")
}
expectEq("identifiant vide refusé", normalizeAvailabilityIdList(["a", " "]).ok, false)
expectEq("liste vide refusée", normalizeAvailabilityIdList([]).ok, false)
expectEq("valeur non tableau refusée", normalizeAvailabilityIdList("a").ok, false)
expectEq(
  "trop d'ids refusés",
  normalizeAvailabilityIdList(
    Array.from({ length: MAX_VENDOR_AVAILABILITY_DELETE_IDS + 1 }, (_, i) => `id-${i}`)
  ).ok,
  false
)

const plan = planAvailabilityDeletion(
  [
    { id: "libre", reservedQuantity: 0 },
    { id: "reserve", reservedQuantity: 1 },
    { id: "historique", reservedQuantity: 0 },
    { id: "actif", reservedQuantity: 0 },
  ],
  [
    { disponibiliteId: "actif", status: "confirmed" },
    { disponibiliteId: "historique", status: "cancelled" },
  ]
)

expectEq("ids supprimables", plan.deletableIds.join(","), "libre,historique")
expectEq("nb blocages", plan.blocked.length, 2)
expectEq(
  "blocage réservation active",
  plan.blocked.find((entry) => entry.id === "actif")?.reason,
  "active_reservation"
)
expectEq(
  "blocage stock réservé",
  plan.blocked.find((entry) => entry.id === "reserve")?.reason,
  "reserved_stock"
)

const vendorRoutes = VENDOR_NAV_ITEMS.map((item) => item.href)
expectEq(
  "page ajout dans la navigation vendeur",
  vendorRoutes.includes("/dashboard/depot/disponibilites"),
  true
)
expectEq(
  "page liste dans la navigation vendeur",
  vendorRoutes.includes("/dashboard/depot/disponibilites-enregistrees"),
  true
)

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
