/**
 * Tests du moteur publicitaire GazPoints (sans base de données).
 *
 * Couvre le registre des 6 emplacements GP-*, le calcul de statut,
 * l'éligibilité de diffusion, la validation des URL et des médias,
 * ainsi que la compatibilité de l'API de cache.
 */

import {
  AD_SLOTS,
  AD_SLOT_IDS,
  AD_SLOT_MAP,
  PUBLICITE_STATUSES,
  computeCampaignStatus,
  getSlotFormat,
  getSlotInfo,
  isPubliciteSlot,
  isPublishedStatus,
  sanitizeCampaignUrl,
  validateMediaValue,
  validatePubliciteUrl,
} from "@/lib/publicite-config"
import {
  isCampaignDeliverable,
  isValidSlotId,
  getEligibleCampaignsForSlot,
} from "@/lib/ad-delivery"
import {
  getCachedPublicitesForSlot,
  getCachedPublicitesForBothSlots,
  fetchPublicitesForBothSlots,
  invalidatePubliciteCache,
  PUBLICITE_CACHE_TAG,
} from "@/lib/publicite"

let pass = 0
const failures: string[] = []

function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name}${detail === undefined ? "" : ` — ${String(detail)}`}`)
  }
}

function expectEq(name: string, actual: unknown, expected: unknown) {
  check(name, actual === expected, `got ${String(actual)} / want ${String(expected)}`)
}

const NOW = new Date("2026-12-21T12:00:00.000Z")
const HOUR = 3_600_000

function campaign(
  overrides: Partial<{
    status: string
    image: string | null
    slotIds: string[] | null
    startAt: Date | null
    endAt: Date | null
  }> = {}
) {
  return {
    status: overrides.status ?? "active",
    image: overrides.image === undefined ? "/uploads/publicite/visuel.webp" : overrides.image,
    slotIds: overrides.slotIds === undefined ? ["GP-PUBLIC-01"] : overrides.slotIds,
    startAt: overrides.startAt ?? null,
    endAt: overrides.endAt ?? null,
  }
}

async function main() {
  console.log("\n=== Tests système publicitaire GazPoints ===")

  console.log("\n[1] Registre des emplacements")
  expectEq("6 emplacements GP-*", AD_SLOT_IDS.length, 6)
  expectEq("AD_SLOTS cohérent", AD_SLOTS.length, 6)
  check("GP-PUBLIC-01 présent", isPubliciteSlot("GP-PUBLIC-01"))
  check("GP-PUBLIC-04 présent", isValidSlotId("GP-PUBLIC-04"))
  check("GP-CLIENT-01 présent", isPubliciteSlot("GP-CLIENT-01"))
  check("GP-VENDOR-01 présent", isPubliciteSlot("GP-VENDOR-01"))
  check("ancien slot home_hero invalide", !isPubliciteSlot("home_hero"))
  check("slot inconnu invalide", !isValidSlotId("GP-INCONNU"))
  expectEq("format GP-PUBLIC-01 = carousel", getSlotFormat("GP-PUBLIC-01"), "carousel")
  expectEq("format GP-PUBLIC-02 = carousel", getSlotFormat("GP-PUBLIC-02"), "carousel")
  expectEq("format GP-PUBLIC-03 = carousel", getSlotFormat("GP-PUBLIC-03"), "carousel")
  expectEq("format GP-PUBLIC-04 = carousel", getSlotFormat("GP-PUBLIC-04"), "carousel")
  expectEq("format GP-CLIENT-01 = carousel", getSlotFormat("GP-CLIENT-01"), "carousel")
  expectEq("format GP-VENDOR-01 = carousel", getSlotFormat("GP-VENDOR-01"), "carousel")
  expectEq("surface GP-CLIENT-01 = client", getSlotInfo("GP-CLIENT-01").surface, "client")
  expectEq("surface GP-VENDOR-01 = vendor", getSlotInfo("GP-VENDOR-01").surface, "vendor")
  check("GP-CLIENT-01 discret", getSlotInfo("GP-CLIENT-01").discreet)
  check("GP-VENDOR-01 discret", getSlotInfo("GP-VENDOR-01").discreet)
  check("tous les slots mappés", AD_SLOT_IDS.every((id) => AD_SLOT_MAP[id]?.id === id))

  console.log("\n[2] Statuts et calcul automatique")
  expectEq("5 statuts", PUBLICITE_STATUSES.length, 5)
  check("active publié", isPublishedStatus("active"))
  check("scheduled publié", isPublishedStatus("scheduled"))
  check("draft non publié", !isPublishedStatus("draft"))
  check("suspended non publié", !isPublishedStatus("suspended"))
  check("expired non publié", !isPublishedStatus("expired"))
  expectEq("sans dates → active", computeCampaignStatus(null, null, NOW), "active")
  expectEq(
    "début futur → scheduled",
    computeCampaignStatus(new Date(NOW.getTime() + HOUR), new Date(NOW.getTime() + 2 * HOUR), NOW),
    "scheduled"
  )
  expectEq(
    "dans la fenêtre → active",
    computeCampaignStatus(new Date(NOW.getTime() - HOUR), new Date(NOW.getTime() + HOUR), NOW),
    "active"
  )
  expectEq(
    "fin passée → expired",
    computeCampaignStatus(new Date(NOW.getTime() - 2 * HOUR), new Date(NOW.getTime() - HOUR), NOW),
    "expired"
  )
  expectEq(
    "fin exactement maintenant → expired",
    computeCampaignStatus(null, NOW, NOW),
    "expired"
  )

  console.log("\n[3] Éligibilité de diffusion")
  check("active sans dates éligible", isCampaignDeliverable(campaign(), NOW, "GP-PUBLIC-01"))
  check("scheduled dans fenêtre éligible", isCampaignDeliverable(campaign({ status: "scheduled" }), NOW, "GP-PUBLIC-01"))
  check("draft non éligible", !isCampaignDeliverable(campaign({ status: "draft" }), NOW))
  check("suspended non éligible", !isCampaignDeliverable(campaign({ status: "suspended" }), NOW))
  check("expired non éligible", !isCampaignDeliverable(campaign({ status: "expired" }), NOW))
  check("sans média non éligible", !isCampaignDeliverable(campaign({ image: null }), NOW))
  check("média vide non éligible", !isCampaignDeliverable(campaign({ image: "   " }), NOW))
  check(
    "début futur non éligible",
    !isCampaignDeliverable(campaign({ startAt: new Date(NOW.getTime() + HOUR) }), NOW)
  )
  check(
    "fin passée non éligible",
    !isCampaignDeliverable(campaign({ endAt: new Date(NOW.getTime() - HOUR) }), NOW)
  )
  check(
    "fin exactement maintenant non éligible",
    !isCampaignDeliverable(campaign({ endAt: NOW }), NOW)
  )
  check(
    "mauvais slot non éligible",
    !isCampaignDeliverable(campaign({ slotIds: ["GP-PUBLIC-01"] }), NOW, "GP-PUBLIC-02")
  )
  check(
    "slotIds vide non éligible pour un slot",
    !isCampaignDeliverable(campaign({ slotIds: [] }), NOW, "GP-PUBLIC-01")
  )
  const multi = campaign({ slotIds: ["GP-PUBLIC-01", "GP-PUBLIC-03"] })
  check("campagne multi-slots éligible slot 1", isCampaignDeliverable(multi, NOW, "GP-PUBLIC-01"))
  check("campagne multi-slots éligible slot 3", isCampaignDeliverable(multi, NOW, "GP-PUBLIC-03"))
  check("campagne multi-slots non éligible slot 2", !isCampaignDeliverable(multi, NOW, "GP-PUBLIC-02"))

  console.log("\n[4] Validation des URL de redirection")
  expectEq("URL vide acceptée", validatePubliciteUrl(""), null)
  expectEq("null accepté", validatePubliciteUrl(null), null)
  expectEq("https valide", validatePubliciteUrl("https://www.gazpoints.com/promo"), null)
  expectEq("http valide", validatePubliciteUrl("http://example.com"), null)
  check("javascript rejeté", validatePubliciteUrl("javascript:alert(1)") !== null)
  check("data rejeté", validatePubliciteUrl("data:text/html,<script>") !== null)
  check("file rejeté", validatePubliciteUrl("file:///etc/passwd") !== null)
  check("ftp rejeté", validatePubliciteUrl("ftp://example.com") !== null)
  check("localhost rejeté", validatePubliciteUrl("http://localhost:3000") !== null)
  check("IP privée rejetée", validatePubliciteUrl("http://192.168.1.10") !== null)
  check("172.16 privée rejetée", validatePubliciteUrl("http://172.16.0.1") !== null)
  check("URL invalide rejetée", validatePubliciteUrl("pas une url") !== null)
  expectEq(
    "sanitize URL sûre",
    sanitizeCampaignUrl(" https://www.gazpoints.com "),
    "https://www.gazpoints.com"
  )
  expectEq("sanitize URL dangereuse → null", sanitizeCampaignUrl("javascript:alert(1)"), null)

  console.log("\n[5] Validation des médias")
  expectEq(
    "chemin local valide",
    validateMediaValue("/uploads/publicite/abc.webp", "image"),
    null
  )
  expectEq(
    "vidéo locale valide",
    validateMediaValue("/uploads/publicite/abc.mp4", "video"),
    null
  )
  check("média vide rejeté", validateMediaValue("", "image") !== null)
  check("traversée de chemin rejetée", validateMediaValue("/uploads/publicite/../secret", "image") !== null)
  check("data-URL image acceptée", validateMediaValue("data:image/png;base64,AAAA", "image") === null)
  check("data-URL vidéo rejetée", validateMediaValue("data:image/png;base64,AAAA", "video") !== null)
  check("URL javascript de média rejetée", validateMediaValue("javascript:alert(1)", "image") !== null)
  check("protocole non http rejeté", validateMediaValue("ftp://example.com/a.png", "image") !== null)

  console.log("\n[6] Botte de cache et robustesse")
  check("tag de cache défini", typeof PUBLICITE_CACHE_TAG === "string" && PUBLICITE_CACHE_TAG.length > 0)
  check("getCachedPublicitesForSlot disponible", typeof getCachedPublicitesForSlot === "function")
  check("getCachedPublicitesForBothSlots disponible", typeof getCachedPublicitesForBothSlots === "function")
  check("fetchPublicitesForBothSlots disponible", typeof fetchPublicitesForBothSlots === "function")
  check("invalidatePubliciteCache disponible", typeof invalidatePubliciteCache === "function")
  const invalid = await getEligibleCampaignsForSlot("home_hero")
  expectEq("slot invalide → aucune campagne sans requête DB", invalid.length, 0)

  console.log(`\n=== RÉSULTAT: ${pass} PASS / ${failures.length} FAIL ===`)
  if (failures.length > 0) {
    console.log("Échecs:", failures.join(" | "))
    process.exit(1)
  }
}

main().catch((err) => {
  console.error("Erreur de test:", err)
  process.exit(1)
})
