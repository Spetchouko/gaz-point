/**
 * Tests des schémas de validation publicitaire GazPoints.
 *
 * Importe les vrais schémas Zod utilisés par l'API admin
 * (`lib/publicite-validation.ts`) :
 * - création de campagne : visuel obligatoire, 1+ emplacement GP-*,
 *   URL de redirection sûre, dates cohérentes ;
 * - mise à jour : action suspend/reactivate, aucune modification refusée ;
 * - conversions utilitaires de dates/URL.
 */

import {
  campaignCreateSchema,
  campaignUpdateSchema,
  toOptionalDate,
  toOptionalUrl,
} from "@/lib/publicite-validation"
import {
  AD_SLOT_IDS,
  inferMediaType,
  validateMediaFile,
} from "@/lib/publicite-config"

let pass = 0
const failures: string[] = []

function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(
      `  FAIL ${name}${detail === undefined ? "" : ` — ${String(detail)}`}`
    )
  }
}

function expectOk(name: string, result: { success: boolean; error?: { issues: unknown[] } }) {
  check(
    name,
    result.success,
    result.success
      ? undefined
      : result.error?.issues.map((i) => JSON.stringify(i)).join("; ")
  )
}

function expectReject(name: string, result: { success: boolean }) {
  check(name, !result.success, "aurait dû être rejeté")
}

const IMAGE = "/uploads/publicite/visuel.webp"
const VIDEO = "/uploads/publicite/visuel.mp4"

console.log("\nTests de validation publicitaire GazPoints")

console.log("\n[1] Création — visuel obligatoire")
expectOk(
  "campagne image valide",
  campaignCreateSchema.safeParse({ image: IMAGE, slotIds: ["GP-PUBLIC-01"] })
)
expectOk(
  "campagne vidéo valide (type explicite)",
  campaignCreateSchema.safeParse({
    image: VIDEO,
    mediaType: "video",
    slotIds: ["GP-PUBLIC-01"],
  })
)
expectOk(
  "campagne vidéo valide (type déduit de l'extension)",
  campaignCreateSchema.safeParse({ image: VIDEO, slotIds: ["GP-PUBLIC-03"] })
)
expectReject(
  "image absente rejetée",
  campaignCreateSchema.safeParse({ slotIds: ["GP-PUBLIC-01"] })
)
expectReject(
  "image vide rejetée",
  campaignCreateSchema.safeParse({ image: "", slotIds: ["GP-PUBLIC-01"] })
)
expectReject(
  "image null rejetée",
  campaignCreateSchema.safeParse({ image: null, slotIds: ["GP-PUBLIC-01"] })
)
expectReject(
  "protocole dangereux de média rejeté",
  campaignCreateSchema.safeParse({
    image: "javascript:alert(1)",
    slotIds: ["GP-PUBLIC-01"],
  })
)
expectReject(
  "traversée de chemin rejetée",
  campaignCreateSchema.safeParse({
    image: "/uploads/publicite/../secret.png",
    slotIds: ["GP-PUBLIC-01"],
  })
)
expectReject(
  "data-URL vidéo rejetée",
  campaignCreateSchema.safeParse({
    image: "data:image/png;base64,AAAA",
    mediaType: "video",
    slotIds: ["GP-PUBLIC-01"],
  })
)
expectOk(
  "data-URL image acceptée (compatibilité)",
  campaignCreateSchema.safeParse({
    image: "data:image/png;base64,AAAA",
    slotIds: ["GP-PUBLIC-01"],
  })
)

console.log("\n[2] Création — emplacements GP-*")
expectOk(
  "un emplacement valide",
  campaignCreateSchema.safeParse({ image: IMAGE, slotIds: ["GP-PUBLIC-01"] })
)
expectOk(
  "plusieurs emplacements valides",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01", "GP-PUBLIC-03", "GP-CLIENT-01"],
  })
)
const dedup = campaignCreateSchema.safeParse({
  image: IMAGE,
  slotIds: ["GP-PUBLIC-01", "GP-PUBLIC-01", "GP-VENDOR-01"],
})
check(
  "doublons d'emplacements dédupliqués",
  dedup.success && dedup.data.slotIds.length === 2,
  dedup.success ? dedup.data.slotIds.join(",") : "rejeté"
)
expectReject(
  "aucun emplacement rejeté",
  campaignCreateSchema.safeParse({ image: IMAGE, slotIds: [] })
)
expectReject(
  "ancien slot home_hero rejeté",
  campaignCreateSchema.safeParse({ image: IMAGE, slotIds: ["home_hero"] })
)
expectReject(
  "emplacement inconnu rejeté",
  campaignCreateSchema.safeParse({ image: IMAGE, slotIds: ["GP-INCONNU"] })
)
check(
  "les 6 emplacements GP-* sont acceptés",
  AD_SLOT_IDS.every(
    (slot) =>
      campaignCreateSchema.safeParse({ image: IMAGE, slotIds: [slot] }).success
  )
)

console.log("\n[3] Création — URL de redirection")
expectOk(
  "https public accepté",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    linkUrl: "https://www.gazpoints.com/promo",
  })
)
expectOk(
  "linkUrl vide accepté (pas de redirection)",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    linkUrl: "",
  })
)
expectReject(
  "javascript: rejeté",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    linkUrl: "javascript:alert(1)",
  })
)
expectReject(
  "data: rejeté",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    linkUrl: "data:text/html,<script>",
  })
)
expectReject(
  "localhost rejeté",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    linkUrl: "http://localhost:3000",
  })
)
expectReject(
  "URL non http rejetée",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    linkUrl: "ftp://example.com",
  })
)

console.log("\n[4] Création — dates de diffusion")
expectOk(
  "pas de dates accepté",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    startAt: null,
    endAt: null,
  })
)
expectOk(
  "début seul accepté",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    startAt: "2026-12-20T10:00:00",
  })
)
expectOk(
  "fin seule acceptée",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    endAt: "2026-12-25T10:00:00",
  })
)
expectOk(
  "fin postérieure au début acceptée",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    startAt: "2026-12-20T10:00:00",
    endAt: "2026-12-25T10:00:00",
  })
)
expectReject(
  "fin antérieure au début rejetée",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    startAt: "2026-12-25T10:00:00",
    endAt: "2026-12-20T10:00:00",
  })
)
expectReject(
  "fin égale au début rejetée",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    startAt: "2026-12-20T10:00:00",
    endAt: "2026-12-20T10:00:00",
  })
)
expectReject(
  "date invalide rejetée",
  campaignCreateSchema.safeParse({
    image: IMAGE,
    slotIds: ["GP-PUBLIC-01"],
    startAt: "pas-une-date",
  })
)

console.log("\n[5] Mise à jour")
expectOk(
  "action suspend acceptée",
  campaignUpdateSchema.safeParse({ action: "suspend" })
)
expectOk(
  "action reactivate acceptée",
  campaignUpdateSchema.safeParse({ action: "reactivate" })
)
expectReject(
  "action inconnue rejetée",
  campaignUpdateSchema.safeParse({ action: "delete" })
)
expectReject(
  "objet vide rejeté",
  campaignUpdateSchema.safeParse({})
)
expectOk(
  "mise à jour des emplacements",
  campaignUpdateSchema.safeParse({ slotIds: ["GP-PUBLIC-02"] })
)
expectReject(
  "mise à jour vers un emplacement invalide rejetée",
  campaignUpdateSchema.safeParse({ slotIds: ["home_hero"] })
)
expectReject(
  "mise à jour avec URL dangereuse rejetée",
  campaignUpdateSchema.safeParse({ linkUrl: "javascript:void(0)" })
)
expectReject(
  "mise à jour avec dates incohérentes rejetée",
  campaignUpdateSchema.safeParse({
    startAt: "2026-12-25T10:00:00",
    endAt: "2026-12-20T10:00:00",
  })
)

console.log("\n[6] Utilitaires et inférence de type")
check("toOptionalDate(undefined) → undefined", toOptionalDate(undefined) === undefined)
check("toOptionalDate('') → null", toOptionalDate("") === null)
const parsedDate = toOptionalDate("2026-12-20T10:00:00")
check(
  "toOptionalDate(date) → Date valide",
  parsedDate instanceof Date && Number.isFinite(parsedDate.getTime())
)
check("toOptionalUrl(undefined) → undefined", toOptionalUrl(undefined) === undefined)
check("toOptionalUrl('  ') → null", toOptionalUrl("   ") === null)
check(
  "toOptionalUrl trim",
  toOptionalUrl(" https://www.gazpoints.com ") === "https://www.gazpoints.com"
)
check("infère image par défaut", inferMediaType("/uploads/publicite/a.webp") === "image")
check("infère vidéo .mp4", inferMediaType("/uploads/publicite/a.mp4") === "video")
check("infère vidéo .webm", inferMediaType("https://cdn.example.com/a.webm?v=1") === "video")

// validateMediaFile : File n'existe pas forcément partout dans tsx, on fabrique un objet minimal.
const fakeFile = (type: string, size: number) =>
  ({ type, size } as unknown as File)
check("fichier vide refusé", validateMediaFile(fakeFile("image/png", 0)) !== null)
check(
  "image PNG valide acceptée",
  validateMediaFile(fakeFile("image/png", 1024)) === null
)
check(
  "image > 5 Mo refusée",
  validateMediaFile(fakeFile("image/png", 5 * 1024 * 1024 + 1)) !== null
)
check(
  "vidéo MP4 valide acceptée",
  validateMediaFile(fakeFile("video/mp4", 1024 * 1024)) === null
)
check(
  "vidéo > 20 Mo refusée",
  validateMediaFile(fakeFile("video/mp4", 20 * 1024 * 1024 + 1)) !== null
)
check(
  "type non supporté refusé",
  validateMediaFile(fakeFile("application/pdf", 1024)) !== null
)

console.log(`\nRÉSULTAT: ${pass} PASS / ${failures.length} FAIL`)
if (failures.length > 0) {
  console.log("Échecs:", failures.join(" | "))
  process.exit(1)
}
