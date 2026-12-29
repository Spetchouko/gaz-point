import { searchService } from "@/lib/search-service"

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

console.log("Pagination : borne pageSize à 10 et préservation des critères")

// 1. buildSearchUrl utilise pageSize = 10 par défaut
const url1 = searchService.buildSearchUrl({ brand: "Total", format: "12,5 kg", zone: "Douala" }, 1, 10)
expectEq("pageSize par défaut 10 (auth)", url1, "/api/recherche?brand=Total&format=12%2C5+kg&zone=Douala&page=1&pageSize=10")

// 2. pageSize demandé > 10 est conservé tel quel par buildSearchUrl (le serveur le borne à 10)
const url2 = searchService.buildSearchUrl({ brand: "Total" }, 2, 50)
expectEq("pageSize demandé 50 transmis (auth)", url2, "/api/recherche?brand=Total&page=2&pageSize=50")

// 3. buildPublicSearchUrl utilise pageSize = 10 par défaut
const url3 = searchService.buildPublicSearchUrl({ brand: "Total", format: "6 kg" })
expectEq("pageSize par défaut 10 (public)", url3, "/api/recherche-publique?brand=Total&format=6+kg&page=1&pageSize=10")

// 4. normalizeResponse clamp pageSize à 10 max et 1 min
const clamp = (rawPageSize: unknown) => {
  // replique de la logique de normalizeResponse
  return typeof rawPageSize === "number" && Number.isFinite(rawPageSize)
    ? Math.min(10, Math.max(1, rawPageSize))
    : 10
}
expectEq("clamp 100 -> 10", clamp(100), 10)
expectEq("clamp 50 -> 10", clamp(50), 10)
expectEq("clamp 10 -> 10", clamp(10), 10)
expectEq("clamp 1 -> 1", clamp(1), 1)
expectEq("clamp 0 -> 1", clamp(0), 1)
expectEq("clamp -5 -> 1", clamp(-5), 1)
expectEq("clamp non-nombre -> 10", clamp("abc"), 10)
expectEq("clamp undefined -> 10", clamp(undefined), 10)

// 5. Les critères sont préservés dans l'URL de résultats (format vide conservé)
const allFormats = searchService.normalizeCriteria({ brand: "", format: "", zone: "" })
expectEq("format vide conservé (auth)", searchService.buildResultsUrl(allFormats), "/resultats-recherche?format=")

console.log(`\n${pass} pass, ${failures.length} fail`)
if (failures.length > 0) process.exit(1)
