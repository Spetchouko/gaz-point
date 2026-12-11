import { readFileSync } from "node:fs"
import path from "node:path"
import {
  isUsableDashboardHistoryEntry,
  pathnameOfFullPath,
  previousDashboardHistoryEntry,
  reconcileDashboardNavStack,
  resolveDashboardBackTarget,
  resolveDashboardBreadcrumb,
} from "@/lib/dashboard-back-navigation"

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

function targetHref(pathname: string, role: "client" | "vendor" | "admin" | "collaborateur") {
  return resolveDashboardBackTarget(pathname, role)?.href ?? null
}

function targetLabels(pathname: string, role: "client" | "vendor" | "admin" | "collaborateur") {
  const target = resolveDashboardBackTarget(pathname, role)
  return target ? `${target.topLabel} | ${target.label}` : null
}

function crumbs(pathname: string, role: "client" | "vendor" | "admin" | "collaborateur") {
  return resolveDashboardBreadcrumb(pathname, role)
    .map((crumb) => crumb.label)
    .join(" > ")
}

console.log("\n1. Modèle de référence (fiche point de vente vendeur)")

expectEq(
  "détail point de vente -> liste",
  targetHref("/dashboard/depot/points/abc-123", "vendor"),
  "/dashboard/depot/points",
)
expectEq(
  "détail point de vente -> libellés haut/bas du modèle",
  targetLabels("/dashboard/depot/points/abc-123", "vendor"),
  "Retour à la liste | Retour à Mes points de vente",
)
expectEq(
  "modification point de vente -> informations du point",
  targetHref("/dashboard/depot/points/abc-123/modifier", "vendor"),
  "/dashboard/depot/points/abc-123",
)
expectEq(
  "création point de vente -> liste",
  targetHref("/dashboard/depot/points/nouveau", "vendor"),
  "/dashboard/depot/points",
)
expectEq(
  "liste des points -> Vue d'ensemble vendeur",
  targetHref("/dashboard/depot/points", "vendor"),
  "/dashboard/vendeur",
)

console.log("\n2. Vendeur : pages et sous-pages réelles, aucun mélange de rôle")

expectEq(
  "nouvelle disponibilité -> disponibilités",
  targetHref("/dashboard/depot/disponibilites/nouvelle", "vendor"),
  "/dashboard/depot/disponibilites",
)
expectEq(
  "disponibilités enregistrées -> disponibilités",
  targetHref("/dashboard/depot/disponibilites-enregistrees", "vendor"),
  "/dashboard/depot/disponibilites",
)
expectEq(
  "détail disponibilité vendeur -> ses disponibilités",
  targetHref("/dashboard/vendeur/disponibilites/xyz", "vendor"),
  "/dashboard/vendeur/disponibilites",
)
expectEq(
  "détail abonnement -> abonnement",
  targetHref("/dashboard/vendeur/abonnement/detail", "vendor"),
  "/dashboard/vendeur/abonnement",
)
expectEq(
  "services -> Vue d'ensemble vendeur",
  targetHref("/dashboard/depot/services", "vendor"),
  "/dashboard/vendeur",
)
expectEq(
  "réservations vendeur -> Vue d'ensemble vendeur",
  targetHref("/dashboard/depot/reservations", "vendor"),
  "/dashboard/vendeur",
)
expectEq(
  "notifications vendeur -> Vue d'ensemble vendeur",
  targetHref("/dashboard/vendeur/notifications", "vendor"),
  "/dashboard/vendeur",
)
expectEq(
  "avis (route partagée, rôle vendeur) -> Vue d'ensemble vendeur",
  targetHref("/dashboard/avis", "vendor"),
  "/dashboard/vendeur",
)
expectEq("accueil vendeur : aucun retour (pas de boucle)", targetHref("/dashboard/vendeur", "vendor"), null)

console.log("\n3. Client : retour à sa Vue d'ensemble, racine sans boucle")

expectEq(
  "recherches client -> Vue d'ensemble client",
  targetHref("/dashboard/recherches", "client"),
  "/dashboard/client",
)
expectEq(
  "profil client -> Vue d'ensemble client",
  targetHref("/dashboard/profil", "client"),
  "/dashboard/client",
)
expectEq(
  "réservations client -> Vue d'ensemble client",
  targetHref("/dashboard/reservations", "client"),
  "/dashboard/client",
)
expectEq("accueil client : aucun retour (pas de boucle)", targetHref("/dashboard/client", "client"), null)

console.log("\n4. Administrateur / collaborateur : parents routés, jamais de détail inexistant")

expectEq(
  "détail point de vente admin -> autos list",
  targetHref("/dashboard/admin/points-de-vente/abc", "admin"),
  "/dashboard/admin/points-de-vente",
)
expectEq(
  "sous-page utilisateurs admin -> utilisateurs",
  targetHref("/dashboard/admin/utilisateurs/clients", "admin"),
  "/dashboard/admin/utilisateurs",
)
expectEq(
  "accès promo -> vendeurs",
  targetHref("/dashboard/admin/vendeurs/acces-promo", "admin"),
  "/dashboard/admin/vendeurs",
)
expectEq(
  "nouvelle annonce -> annonces",
  targetHref("/dashboard/admin/publicite/nouvelle", "admin"),
  "/dashboard/admin/publicite",
)
expectEq(
  "modifier annonce -> liste (pas de page détail publicité)",
  targetHref("/dashboard/admin/publicite/xyz/modifier", "admin"),
  "/dashboard/admin/publicite",
)
expectEq(
  "observatoire statistiques -> tableau de bord admin",
  targetHref("/dashboard/admin/statistiques", "admin"),
  "/dashboard/admin",
)
expectEq("accueil admin : aucun retour (pas de boucle)", targetHref("/dashboard/admin", "admin"), null)
expectEq(
  "espace admin vu par un collaborateur -> son tableau de bord",
  targetHref("/dashboard/admin", "collaborateur"),
  "/dashboard/collaborateur",
)
expectEq(
  "résultats collaborateur -> tableau de bord collaborateur",
  targetHref("/dashboard/collaborateur/resultats-recherche", "collaborateur"),
  "/dashboard/collaborateur",
)

console.log("\n5. Sécurité des destinations : jamais la page courante, la connexion ou l'externe")

const unsafePaths: Array<[string, "client" | "vendor" | "admin" | "collaborateur"]> = [
  ["/dashboard/vendeur", "vendor"],
  ["/dashboard/client", "client"],
  ["/dashboard/admin", "admin"],
  ["/connexion", "client"],
  ["/", "client"],
  ["https://exemple.test/dashboard", "vendor"],
]
for (const [unsafePath, role] of unsafePaths) {
  const result = resolveDashboardBackTarget(unsafePath, role)
  expectTrue(
    `destination sûre pour ${unsafePath} (${role})`,
    result === null || (result.href !== unsafePath && result.href.startsWith("/dashboard/")),
  )
}

console.log("\n6. Fil d'Ariane")

expectEq(
  "fiche point de vente vendeur",
  crumbs("/dashboard/depot/points/abc-123", "vendor"),
  "Vue d'ensemble > Mes points de vente > Détail du point de vente",
)
expectEq(
  "modification point de vente vendeur",
  crumbs("/dashboard/depot/points/abc-123/modifier", "vendor"),
  "Vue d'ensemble > Mes points de vente > Détail du point de vente > Modifier le point de vente",
)
expectEq("accueil vendeur : crumb unique", crumbs("/dashboard/vendeur", "vendor"), "Vue d'ensemble")
expectEq(
  "recherches client",
  crumbs("/dashboard/recherches", "client"),
  "Vue d'ensemble > Recherchez du Gaz",
)
expectEq(
  "détail point de vente admin",
  crumbs("/dashboard/admin/points-de-vente/abc", "admin"),
  "Vue d'ensemble > Points de vente > Détail du point de vente",
)
expectEq(
  "sous-page utilisateurs admin",
  crumbs("/dashboard/admin/utilisateurs/vendeurs", "admin"),
  "Vue d'ensemble > Utilisateurs > Vendeurs",
)
expectEq(
  "modification annonce admin",
  crumbs("/dashboard/admin/publicite/xyz/modifier", "admin"),
  "Vue d'ensemble > Annonces & Publicités > Modifier l'annonce",
)

console.log("\n7. Historique interne suivi : accès direct, retour, listes avec paramètres")

expectEq("pile vide + arrivée directe", reconcileDashboardNavStack([], "/a").join(","), "/a")
expectEq(
  "nouvelle page ajoutée",
  reconcileDashboardNavStack(["/liste?page=1"], "/detail/1").join(","),
  "/liste?page=1,/detail/1",
)
expectEq(
  "rechargement de la même page : pas de doublon",
  reconcileDashboardNavStack(["/liste", "/detail/1"], "/detail/1").join(","),
  "/liste,/detail/1",
)
expectEq(
  "retour arrière vers la liste : pile tronquée, paramètres conservés",
  reconcileDashboardNavStack(["/dashboard/vendeur", "/liste?page=2&q=gaz", "/detail/1"], "/liste?page=2&q=gaz").join(","),
  "/dashboard/vendeur,/liste?page=2&q=gaz",
)
expectEq(
  "page précédente = entrée avant la courante dans la pile",
  previousDashboardHistoryEntry(["/dashboard/vendeur", "/liste?page=2&q=gaz"], "/liste?page=2&q=gaz"),
  "/dashboard/vendeur",
)
expectEq(
  "accès direct : aucune entrée précédente exploitable",
  previousDashboardHistoryEntry(["/detail/1"], "/detail/1"),
  null,
)
expectEq(
  "même page, seule la recherche change : pas un retour",
  isUsableDashboardHistoryEntry("/liste?page=2", "/liste?page=1"),
  false,
)
expectEq(
  "page précédente dashboard avec recherche : utilisable telle quelle",
  isUsableDashboardHistoryEntry("/dashboard/detail/1", "/dashboard/liste?page=2&q=gaz"),
  true,
)
expectEq(
  "page externe jamais utilisable",
  isUsableDashboardHistoryEntry("/detail/1", "https://exemple.test/liste"),
  false,
)
expectEq(
  "page de connexion jamais utilisable",
  isUsableDashboardHistoryEntry("/detail/1", "/connexion?redirect=/detail/1"),
  false,
)
expectEq("pathnameOfFullPath retire la recherche", pathnameOfFullPath("/liste?page=2&q=x"), "/liste")
expectEq(
  "pile bornée",
  reconcileDashboardNavStack(["/a", "/b", "/c"], "/d", 3).join(","),
  "/b,/c,/d",
)

console.log("\n8. Intégration shell : navigation haut/bas sur toutes les pages, doublons retirés")

const shell = readProjectFile("app/_components/dashboard/dashboard-shell.tsx")
expectTrue("shell : composant de navigation importé", shell.includes("DashboardPageBackNav"))
expectTrue("shell : navigation haute rendue", shell.includes('position="top"'))
expectTrue("shell : navigation basse rendue", shell.includes('position="bottom"'))
expectTrue("shell : masquée pendant les redirections/chargements", shell.includes('status !== "loading"'))

const backNav = readProjectFile("app/_components/dashboard/dashboard-page-back-nav.tsx")
expectTrue("composant : bouton haut outline du modèle", backNav.includes('variant={position === "top" ? "outline" : "ghost"}'))
expectTrue("composant : bouton bas fantôme du modèle", backNav.includes('"ghost"'))
expectTrue("composant : fil d'Ariane accessible", backNav.includes('aria-label="Fil d\'Ariane"') && backNav.includes('aria-current="page"'))
expectTrue("composant : historique interne suivi", backNav.includes("sessionStorage") && backNav.includes("reconcileDashboardNavStack"))
expectTrue("composant : garde modifications non enregistrées", backNav.includes("window.confirm") && backNav.includes("hasUnsavedFormChanges"))

const depotDetail = readProjectFile("app/_components/vendor/depot-detail.tsx")
expectTrue(
  "fiche de référence : anciens boutons locaux retirés (shell)",
  !depotDetail.includes("Retour à Mes points de vente") && !depotDetail.includes("Retour \\u00E0 la liste"),
)
expectTrue(
  "admin points de vente : ancien lien retour local retiré",
  !readProjectFile("app/dashboard/admin/points-de-vente/[id]/page.tsx").includes("Retour à la liste"),
)
expectTrue(
  "admin utilisateurs clients : ancien bouton retour local retiré",
  !readProjectFile("app/dashboard/admin/utilisateurs/clients/page.tsx").includes("Retour à la gestion"),
)
expectTrue(
  "admin publicité modifier : ancien bouton retour local retiré",
  !readProjectFile("app/dashboard/admin/publicite/[id]/modifier/page.tsx").includes("Retour aux publicités"),
)
expectTrue(
  "détail abonnement vendeur : ancien lien retour local retiré",
  !readProjectFile("app/dashboard/vendeur/abonnement/detail/page.tsx").includes("Retour à la page d’abonnement"),
)

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed.`)
  process.exit(1)
}

console.log(`\n${pass} tests passed.`)
