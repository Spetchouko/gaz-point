export const MAX_VENDOR_AVAILABILITY_DELETE_IDS = 200

export const TERMINAL_RESERVATION_STATUSES = [
  "cancelled",
  "collected",
  "completed",
  "expired",
  "terminee",
] as const

const TERMINAL_STATUS_SET = new Set<string>(TERMINAL_RESERVATION_STATUSES)

export type AvailabilityReservationRow = {
  disponibiliteId: string | null
  status: string | null
}

export type OwnedAvailabilityRow = {
  id: string
  reservedQuantity: number
}

export type AvailabilityDeleteBlock = {
  id: string
  reason: "active_reservation" | "reserved_stock"
}

export type AvailabilityDeletePlan = {
  deletableIds: string[]
  blocked: AvailabilityDeleteBlock[]
}

export type NormalizedAvailabilityIds =
  | { ok: true; ids: string[] }
  | { ok: false; reason: "empty" | "invalid" | "too_many" }

export function isActiveReservationStatus(status: string | null | undefined): boolean {
  if (status == null) return true
  const normalized = status.trim().toLowerCase()
  if (normalized.length === 0) return true
  return !TERMINAL_STATUS_SET.has(normalized)
}

export function normalizeAvailabilityIdList(value: unknown): NormalizedAvailabilityIds {
  if (!Array.isArray(value)) return { ok: false, reason: "invalid" }
  if (value.length === 0) return { ok: false, reason: "empty" }
  if (value.length > MAX_VENDOR_AVAILABILITY_DELETE_IDS) {
    return { ok: false, reason: "too_many" }
  }

  const ids: string[] = []
  for (const entry of value) {
    if (typeof entry !== "string") return { ok: false, reason: "invalid" }
    const id = entry.trim()
    if (id.length === 0 || id.length > 128) return { ok: false, reason: "invalid" }
    if (!ids.includes(id)) ids.push(id)
  }

  return ids.length > 0 ? { ok: true, ids } : { ok: false, reason: "empty" }
}

export function planAvailabilityDeletion(
  owned: OwnedAvailabilityRow[],
  reservations: AvailabilityReservationRow[]
): AvailabilityDeletePlan {
  const blockedById = new Map<string, AvailabilityDeleteBlock>()

  for (const reservation of reservations) {
    const id = reservation.disponibiliteId
    if (!id || !isActiveReservationStatus(reservation.status)) continue
    if (!blockedById.has(id)) {
      blockedById.set(id, { id, reason: "active_reservation" })
    }
  }

  const deletableIds: string[] = []
  for (const item of owned) {
    if (blockedById.has(item.id)) continue
    if (item.reservedQuantity > 0) {
      blockedById.set(item.id, { id: item.id, reason: "reserved_stock" })
      continue
    }
    deletableIds.push(item.id)
  }

  return { deletableIds, blocked: [...blockedById.values()] }
}
