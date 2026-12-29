import { readFileSync } from "node:fs"
import path from "node:path"
import {
  UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY,
  resolveVendorSubscriptionDisplay,
  type VendorPaidSubscriptionSnapshot,
  type VendorPromoSnapshot,
} from "@/lib/vendor-subscription-display"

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

function expectIncludes(name: string, content: string, needle: string) {
  expectEq(name, content.includes(needle), true)
}

function expectNotIncludes(name: string, content: string, needle: string) {
  expectEq(name, content.includes(needle), false)
}

function readProjectFile(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8")
}

const DAY_MS = 1000 * 60 * 60 * 24
const NOW = new Date("2026-06-15T10:00:00.000Z")

function daysFromNow(days: number): Date {
  return new Date(NOW.getTime() + days * DAY_MS)
}

function paid(overrides: Partial<VendorPaidSubscriptionSnapshot> = {}): VendorPaidSubscriptionSnapshot {
  return {
    status: "active",
    currentPeriodStart: daysFromNow(-10),
    currentPeriodEnd: daysFromNow(20),
    lastPaymentAt: daysFromNow(-10),
    ...overrides,
  }
}

function promo(overrides: Partial<VendorPromoSnapshot> = {}): VendorPromoSnapshot {
  return {
    status: "active",
    periodStart: daysFromNow(-5),
    periodEnd: daysFromNow(25),
    ...overrides,
  }
}

console.log("\n1. Nouveau vendeur sans abonnement ni promo")

const none = resolveVendorSubscriptionDisplay({
  subscription: null,
  promos: [],
  now: NOW,
})
expectEq("nouveau vendeur : kind", none.kind, "none")
expectEq("nouveau vendeur : titre exact", none.title, "Aucun abonnement souscrit")
expectEq("nouveau vendeur : aucun accès", none.hasAccess, false)
expectEq("nouveau vendeur : source none", none.accessSource, "none")
expectEq("nouveau vendeur : jamais « expiré »", none.message.includes("a expiré"), false)

console.log("\n2. Abonnement payant actif")

const paidActive = resolveVendorSubscriptionDisplay({
  subscription: paid(),
  promos: [],
  now: NOW,
})
expectEq("payant actif : kind", paidActive.kind, "paid_active")
expectEq("payant actif : titre exact", paidActive.title, "Votre abonnement est activé !")
expectEq("payant actif : accès", paidActive.hasAccess, true)
expectEq("payant actif : source", paidActive.accessSource, "subscription")
expectEq("payant actif : jours restants", paidActive.daysRemaining, 20)
expectEq("payant actif : date réelle dans le message", paidActive.message.includes("Votre paiement a été validé"), true)
expectEq("payant actif : fin ISO réelle", paidActive.subscriptionEndDate, daysFromNow(20).toISOString())

console.log("\n3. Abonnement payant expiré")

const paidExpired = resolveVendorSubscriptionDisplay({
  subscription: paid({
    currentPeriodStart: daysFromNow(-40),
    currentPeriodEnd: daysFromNow(-10),
    lastPaymentAt: daysFromNow(-40),
  }),
  promos: [],
  now: NOW,
})
expectEq("payant expiré : kind", paidExpired.kind, "paid_expired")
expectEq("payant expiré : titre exact", paidExpired.title, "Abonnement expiré")
expectEq("payant expiré : aucun accès", paidExpired.hasAccess, false)
expectEq("payant expiré : date réelle", paidExpired.message.includes("5 juin 2026"), true)
expectEq("payant expiré : jours restants nuls", paidExpired.daysRemaining, null)

console.log("\n4. Accès promotionnel actif")

const promoActive = resolveVendorSubscriptionDisplay({
  subscription: null,
  promos: [promo()],
  now: NOW,
})
expectEq("promo actif : kind", promoActive.kind, "promo_active")
expectEq("promo actif : titre exact", promoActive.title, "Accès promotionnel actif")
expectEq("promo actif : plus de message de félicitations dans le titre", promoActive.title.includes("Félicitations"), false)
expectEq("promo actif : plus de formule « accès promotionnel offert » dans le titre", promoActive.title.toLowerCase().includes("accès promotionnel offert"), false)
expectEq("promo actif : accès", promoActive.hasAccess, true)
expectEq("promo actif : source", promoActive.accessSource, "promo")
expectEq("promo actif : jours restants", promoActive.daysRemaining, 25)
expectEq("promo actif : jamais « abonnement expiré »", promoActive.message.includes("Abonnement expiré"), false)
expectEq("promo actif : message contient durée", promoActive.message.includes("Profitez pleinement de toutes les fonctionnalités"), true)

console.log("\n5. Accès promotionnel expiré")

const promoExpired = resolveVendorSubscriptionDisplay({
  subscription: null,
  promos: [
    promo({
      periodStart: daysFromNow(-40),
      periodEnd: daysFromNow(-10),
    }),
  ],
  now: NOW,
})
expectEq("promo expiré : kind", promoExpired.kind, "promo_expired")
expectEq("promo expiré : titre exact", promoExpired.title, "Accès promotionnel expiré")
expectEq("promo expiré : aucun accès", promoExpired.hasAccess, false)
expectEq("promo expiré : jamais « abonnement expiré »", promoExpired.title === "Abonnement expiré", false)
expectEq("promo expiré : date réelle", promoExpired.message.includes("5 juin 2026"), true)

console.log("\n6. Transition promo → payant")

const promoToPaid = resolveVendorSubscriptionDisplay({
  subscription: paid({
    currentPeriodStart: NOW,
    currentPeriodEnd: daysFromNow(30),
    lastPaymentAt: NOW,
  }),
  promos: [promo()],
  now: NOW,
})
expectEq("promo puis payant : kind payant prioritaire", promoToPaid.kind, "paid_active")
expectEq("promo puis payant : source subscription", promoToPaid.accessSource, "subscription")
expectEq("promo puis payant : jours restants payants", promoToPaid.daysRemaining, 30)

console.log("\n7. Renouvellement d'un payant expiré")

const expiredBeforeRenewal = resolveVendorSubscriptionDisplay({
  subscription: paid({
    currentPeriodStart: daysFromNow(-40),
    currentPeriodEnd: daysFromNow(-10),
    lastPaymentAt: daysFromNow(-40),
  }),
  promos: [],
  now: NOW,
})
expectEq("avant renouvellement : expiré", expiredBeforeRenewal.kind, "paid_expired")

const renewed = resolveVendorSubscriptionDisplay({
  subscription: paid({
    currentPeriodStart: NOW,
    currentPeriodEnd: daysFromNow(30),
    lastPaymentAt: NOW,
  }),
  promos: [],
  now: NOW,
})
expectEq("après renouvellement : actif", renewed.kind, "paid_active")
expectEq("après renouvellement : accès", renewed.hasAccess, true)
expectEq("après renouvellement : 30 jours", renewed.daysRemaining, 30)

console.log("\n8. Cas limites de dates et d'historique")

const oldPromoThenActivePromo = resolveVendorSubscriptionDisplay({
  subscription: null,
  promos: [
    promo({ periodStart: daysFromNow(-200), periodEnd: daysFromNow(-170) }),
    promo({ periodStart: daysFromNow(-2), periodEnd: daysFromNow(10) }),
  ],
  now: NOW,
})
expectEq("ancien promo expiré + promo actif : actif", oldPromoThenActivePromo.kind, "promo_active")
expectEq("ancien promo expiré + promo actif : 10 jours", oldPromoThenActivePromo.daysRemaining, 10)

const futurePromo = resolveVendorSubscriptionDisplay({
  subscription: null,
  promos: [promo({ periodStart: daysFromNow(10), periodEnd: daysFromNow(40) })],
  now: NOW,
})
expectEq("promo programmé dans le futur : pas expiré", futurePromo.kind, "none")
expectEq("promo programmé dans le futur : aucun accès", futurePromo.hasAccess, false)

const emptyPaidRow = resolveVendorSubscriptionDisplay({
  subscription: { status: "inactive", currentPeriodStart: null, currentPeriodEnd: null, lastPaymentAt: null },
  promos: [],
  now: NOW,
})
expectEq("ligne payante vide : aucun abonnement", emptyPaidRow.kind, "none")
expectEq("ligne payante vide : jamais expiré", emptyPaidRow.title === "Abonnement expiré", false)

const futurePaidStart = resolveVendorSubscriptionDisplay({
  subscription: paid({
    currentPeriodStart: daysFromNow(5),
    currentPeriodEnd: daysFromNow(35),
    lastPaymentAt: NOW,
  }),
  promos: [],
  now: NOW,
})
expectEq("payant à début futur : pas actif", futurePaidStart.kind === "paid_active", false)
expectEq("payant à début futur : pas expiré", futurePaidStart.kind === "paid_expired", false)

const timezoneCase = resolveVendorSubscriptionDisplay({
  subscription: paid({
    currentPeriodStart: daysFromNow(-29),
    currentPeriodEnd: new Date("2026-06-15T23:30:00.000Z"),
    lastPaymentAt: daysFromNow(-29),
  }),
  promos: [],
  now: NOW,
})
expectEq("fuseau Douala : date du lendemain affichée", timezoneCase.message.includes("Votre paiement a été validé"), true)
expectEq("fuseau Douala : actif", timezoneCase.kind, "paid_active")

expectEq("statut inconnu : kind", UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY.kind, "unknown")
expectEq("statut inconnu : aucun titre inventé", UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY.title, "")
expectEq("statut inconnu : aucun message inventé", UNKNOWN_VENDOR_SUBSCRIPTION_DISPLAY.message, "")

console.log("\n9. Affichage limité à Vue d'ensemble et Abonnement")

const shell = readProjectFile("app/_components/dashboard/dashboard-shell.tsx")
expectIncludes("shell : message réservé à la Vue d'ensemble", shell, 'pathname === "/dashboard/vendeur"')
expectIncludes("shell : statut inconnu masqué", shell, 'effectiveDisplay.kind !== "unknown"')
expectNotIncludes("shell : plus de titre promo codé en dur", shell, "Accès promotionnel actif")
expectNotIncludes("shell : plus de titre expiré codé en dur", shell, "Abonnement expiré")
expectNotIncludes("shell : plus de titre aucun abonnement codé en dur", shell, "Aucun abonnement souscrit")

const vendorLayout = readProjectFile("app/dashboard/vendeur/layout.tsx")
expectIncludes("layout vendeur : transmet la situation réelle via le helper central", vendorLayout, "getVendorShellAccessProps")
expectIncludes("helper central : transmet la situation réelle au shell", readProjectFile("lib/vendor-access.ts"), "subscriptionDisplay: access.display")

const rootLayout = readProjectFile("app/dashboard/layout.tsx")
expectNotIncludes("routes dépôt : aucun display transmis au shell global", rootLayout, "subscriptionDisplay")

const depotList = readProjectFile("app/_components/vendor/depot-list.tsx")
expectNotIncludes("points de vente : aucun message d'abonnement", depotList, "Abonnement expiré")
expectNotIncludes("points de vente : aucun message promo", depotList, "Accès promotionnel actif")
expectNotIncludes("points de vente : aucun titre aucun abonnement", depotList, "Aucun abonnement souscrit")

const overview = readProjectFile("app/_components/vendor/vendor-overview.tsx")
expectNotIncludes("vue d'ensemble : pas de second message codé", overview, "Abonnement expiré")
expectNotIncludes("vue d'ensemble : pas de second message promo", overview, "Accès promotionnel actif")

const subscriptionPage = readProjectFile("app/dashboard/vendeur/abonnement/page.tsx")
expectIncludes("page Abonnement : lit le display central", subscriptionPage, "data.display")
expectIncludes("page Abonnement : titre réel", subscriptionPage, "display.title")
expectIncludes("page Abonnement : message réel", subscriptionPage, "display.message")
expectIncludes("page Abonnement : lecture sans cache", subscriptionPage, 'cache: "no-store"')
expectNotIncludes("page Abonnement : plus de statut inventé en erreur", subscriptionPage, 'status: "missing", currentPeriodEnd: null')
expectNotIncludes("page Abonnement : plus d'alerte bientôt expiré codée", subscriptionPage, "Abonnement bientôt expiré")
expectNotIncludes("page Abonnement : plus d'inactif générique", subscriptionPage, "Votre abonnement est inactif")

const statusRoute = readProjectFile("app/api/vendor/subscription/status/route.ts")
expectIncludes("API statut : vérification centrale", statusRoute, "checkVendorAccess")
expectIncludes("API statut : réponse sans cache", statusRoute, "no-store")
expectIncludes("API statut : expose le display", statusRoute, "display: access.display")

const hook = readFileSync(path.join(process.cwd(), "lib/use-vendor-access.ts"), "utf8")
expectIncludes("hook client : passe par l'API centrale", hook, "/api/vendor/subscription/status")
expectNotIncludes("hook client : plus d'accès BDD navigateur", hook, 'from "@/db"')
expectNotIncludes("hook client : plus de schéma BDD navigateur", hook, 'from "@/db/schema"')

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
