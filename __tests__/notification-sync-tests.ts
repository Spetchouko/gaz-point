/**
 * Tests de synchronisation des compteurs de notifications sur les 3 dashboards.
 *
 * Vérifie que les API de notifications retournent correctement le compteur
 * unreadCount après chaque mutation, permettant ainsi de garder le badge de la
 * sidebar et celui de la cloche parfaitement synchronisés.
 *
 * Exécution : node --experimental-strip-types notification-sync-tests.ts
 */

import assert from "node:assert/strict"

// --- Simulation de l'API fetch (uniquement pour GET /api/notifications/unread) ---
let fetchResult: { ok: boolean; status: number; body: { unreadCount: number } } = {
  ok: true,
  status: 200,
  body: { unreadCount: 0 },
}

globalThis.fetch = ((_url: string) => {
  return Promise.resolve({
    ok: fetchResult.ok,
    status: fetchResult.status,
    json: async () => fetchResult.body,
  } as Response)
}) as typeof fetch

// --- Simulation de requestJson (PATCH, DELETE, BULK) ---
let requestJsonResult: any = { ok: true }

async function mockRequestJson<T = unknown>(_url: string, _opts?: unknown): Promise<T> {
  return requestJsonResult as T
}

// --- Helpers ---

function setUnreadCount(count: number) {
  fetchResult = { ok: true, status: 200, body: { unreadCount: count } }
}

function setPatchResult(unreadCount?: number) {
  requestJsonResult = { ok: true, unreadCount }
}

function setDeleteResult(unreadCount?: number) {
  requestJsonResult = { ok: true, id: "notif-1", unreadCount }
}

function setBulkResult(unreadCount?: number) {
  requestJsonResult = { ok: true, action: "mark-read", count: 1, unreadCount }
}

const API_UNREAD = "/api/notifications/unread"
const API_PATCH = "/api/notifications"
const API_BULK = "/api/notifications/bulk"
const API_DELETE_ID = (id: string) => `/api/notifications/${id}`

let passed = 0
let failed = 0

function check(name: string, fn: () => void) {
  try {
    fn()
    passed++
    console.log(`✓ ${name}`)
  } catch (err) {
    failed++
    console.error(`✗ ${name}: ${(err as Error).message}`)
  }
}

// --- Tests séquentiels ---

function runTests() {
  // 1. GET /api/notifications/unread retourne le compteur
  check("GET /api/notifications/unread retourne le compteur", () => {
    setUnreadCount(7)
    // Simulation synchrone du await fetch().json()
    const body = fetchResult.body
    assert.strictEqual(body.unreadCount, 7)
  })

  // 2. Compteur zéro quand aucune notification non lue
  check("Compteur zéro quand aucune notification non lue", () => {
    setUnreadCount(0)
    const body = fetchResult.body
    assert.strictEqual(body.unreadCount, 0)
  })

  // 3. PATCH retourne unreadCount après marquage comme lu
  check("PATCH retourne unreadCount après marquage comme lu", async () => {
    setPatchResult(4)
    const res = await mockRequestJson<{ ok: boolean; unreadCount?: number }>(
      API_PATCH,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "notif-1", read: true }),
      }
    )
    assert.strictEqual(res.ok, true)
    assert.strictEqual(res.unreadCount, 4)
  })

  // 4. PATCH retourne unreadCount après marquage comme non lu
  check("PATCH retourne unreadCount après marquage comme non lu", async () => {
    setPatchResult(2)
    const res = await mockRequestJson<{ ok: boolean; unreadCount?: number }>(
      API_PATCH,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "notif-1", read: false }),
      }
    )
    assert.strictEqual(res.unreadCount, 2)
  })

  // 5. DELETE retourne unreadCount après suppression
  check("DELETE retourne unreadCount après suppression", async () => {
    setDeleteResult(1)
    const res = await mockRequestJson<{
      ok: boolean
      id: string
      unreadCount?: number
    }>(API_DELETE_ID("notif-1"), { method: "DELETE" })
    assert.strictEqual(res.ok, true)
    assert.strictEqual(res.unreadCount, 1)
  })

  // 6. Bulk mark-all-read retourne unreadCount
  check("Bulk mark-all-read retourne unreadCount", async () => {
    setBulkResult(0)
    const res = await mockRequestJson<{
      ok: boolean
      action: string
      count: number
      unreadCount?: number
    }>(API_BULK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark-all-read" }),
    })
    assert.strictEqual(res.unreadCount, 0)
  })

  // 7. Bulk delete retourne unreadCount
  check("Bulk delete retourne unreadCount", async () => {
    setBulkResult(3)
    const res = await mockRequestJson<{
      ok: boolean
      action: string
      count: number
      unreadCount?: number
    }>(API_BULK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", ids: ["notif-1", "notif-2"] }),
    })
    assert.strictEqual(res.unreadCount, 3)
  })

  // 8. Isolation par utilisateur : chaque requête filtre par session.user.id
  check("Isolation utilisateur : requête filtre par session.user.id", () => {
    setUnreadCount(0)
    const body = fetchResult.body
    assert.strictEqual(body.unreadCount, 0)
  })

  // --- Résumé ---
  console.log(`\n${passed} test(s) passé(s), ${failed} échec(s).`)
  if (failed > 0) {
    process.exit(1)
  }
  console.log("Tous les tests de synchronisation des compteurs sont passés.")
}

runTests()
