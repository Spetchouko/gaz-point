/**
 * Tests de validation de la création publicitaire (Phase 2).
 *
 * Couvre les nouvelles règles métier :
 * - Image obligatoire (pas de null, pas de chaîne vide)
 * - Date de fin postérieure à la date de début
 * - Champ status présent et valide
 * - Rejet des dates incohérentes
 *
 * Ces tests sont purs (pas de base de données) et vérifient la logique
 * de validation côté serveur reproduite depuis
 * app/api/admin/publicite/route.ts et
 * app/_components/publicite/PubliciteForm.tsx.
 */

import * as z from "zod"

// ── Schéma de validation (reproduit exactement depuis route.ts + form) ──
const PUBLICITE_STATUSES = ["draft", "active", "scheduled", "suspended", "expired"] as const

const publiciteFormSchema = z.object({
  title: z.string().max(60).nullable().optional(),
  description: z.string().max(160).nullable().optional(),
  image: z.string().nullable().optional().refine((val) => val != null && val !== "", {
    message: "Une image est requise",
  }),
  linkUrl: z.string().nullable().optional(),
  slot: z.enum(["home_hero", "home_search", "PUBLIC_ABOVE_BENEFITS", "PUBLIC_ABOVE_SUBSCRIPTION_PLANS"]),
  status: z.enum(PUBLICITE_STATUSES).optional(),
  startAt: z.string().nullable().optional(),
  endAt: z.string().nullable().optional(),
  duration: z.number().int().min(5).max(30).nullable().optional(),
  priority: z.number().int().min(0).max(100).nullable().optional(),
  mode: z.enum(["composed", "full_banner"]),
  campaignName: z.string().max(60).nullable().optional(),
}).refine((data) => {
  if (data.mode === "composed" && (!data.title || !data.title.trim())) {
    return false
  }
  if (data.mode === "full_banner" && (!data.campaignName || !data.campaignName?.trim())) {
    return false
  }
  // Date de fin postérieure à la date de début
  if (data.startAt && data.endAt) {
    const startMs = new Date(data.startAt).getTime()
    const endMs = new Date(data.endAt).getTime()
    if (endMs <= startMs) {
      return false
    }
  }
  return true
}, {
  message: "La date de fin doit être postérieure à la date de début",
  path: ["endAt"],
})

let pass = 0
const failures: string[] = []

function expectOk(name: string, data: unknown) {
  const result = publiciteFormSchema.safeParse(data)
  if (result.success) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name} — ${result.error.errors.map((e: any) => e.message).join(", ")}`)
  }
}

function expectReject(name: string, data: unknown) {
  const result = publiciteFormSchema.safeParse(data)
  if (!result.success) {
    pass += 1
    console.log(`  PASS ${name}`)
  } else {
    failures.push(name)
    console.log(`  FAIL ${name} — aurait dû être rejeté`)
  }
}

console.log("Tests de validation création publicitaire\n")

// ── Image obligatoire ──
console.log("[1] Image requise")

expectOk("publicité avec image valide", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
})

expectReject("publicité sans image (image vide)", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "",
})

expectReject("publicité sans image (image null)", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: null,
})

// Note : image absente (clé non présente) est acceptée par Zod et rejetée
// au niveau du handler API (voir app/api/admin/publicite/route.ts POST).
// Le formulaire client bloque aussi à l'étape "content" via isStepValid.

// ── Dates cohérentes ──
console.log("\n[2] Cohérence des dates")

expectOk("pas de dates", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  startAt: null,
  endAt: null,
})

expectOk("date de début seulement", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  startAt: "2026-12-20T10:00:00",
  endAt: null,
})

expectOk("date de fin seulement", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  startAt: null,
  endAt: "2026-12-25T10:00:00",
})

expectOk("fin après début", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  startAt: "2026-12-20T10:00:00",
  endAt: "2026-12-25T10:00:00",
})

expectReject("fin avant début", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  startAt: "2026-12-25T10:00:00",
  endAt: "2026-12-20T10:00:00",
})

expectReject("fin égale au début", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  startAt: "2026-12-20T10:00:00",
  endAt: "2026-12-20T10:00:00",
})

// ── Statut ──
console.log("\n[3] Statut de publication")

expectOk("statut draft (défaut à la création)", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  status: "draft",
})

expectOk("statut active", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  status: "active",
})

expectOk("statut scheduled", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  status: "scheduled",
})

expectReject("statut invalide", {
  mode: "composed",
  title: "Ma pub",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
  status: "archived",
})

// ── Mode composed / full_banner ──
console.log("\n[4] Mode et titre / campagne")

expectOk("composed avec titre", {
  mode: "composed",
  title: "Mon titre",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
})

expectReject("composed sans titre", {
  mode: "composed",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
})

expectOk("full_banner avec campaignName", {
  mode: "full_banner",
  campaignName: "Ma campagne",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
})

expectReject("full_banner sans campaignName", {
  mode: "full_banner",
  slot: "home_hero",
  image: "data:image/webp;base64,abc123",
})

// ── Résumé ──
if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) échoué(s).`)
  process.exit(1)
}

console.log(`\n${pass} tests passés.`)
