"use client"

import { useCallback, useMemo } from "react"
import type { ClientReservationResult } from "@/lib/client-reservation"
import type { SearchResultItem } from "@/lib/search-service"
import DisponibiliteReservationModal from "@/app/_components/disponibilite-reservation-modal"

export type ReservationResult = ClientReservationResult

type PointData = {
  id: string
  name: string
  district: string
  address: string
  phone: string | null
  brand: string | null
  format: string | null
  disponibiliteId: string
  hasDelivery: boolean
  deliveryFee?: number | null
  hasExchange: boolean
  hasGasSale: boolean
  consigneTarifs?: { brand: string; format: string; price: number }[]
  gasSaleTarifs?: { brand: string; format: string; price: number }[]
  maxQuantity?: number | null
}

/**
 * Mappe un PointData vers la forme SearchResultItem attendue par
 * DisponibiliteReservationModal. Le détail complet est récupéré par l'API
 * /api/disponibilite/[id] depuis le composant de réservation.
 */
function mapPointToSearchItem(point: PointData | null): SearchResultItem | null {
  if (!point) return null

  return {
    id: point.id,
    name: point.name,
    district: point.district,
    address: point.address,
    phone: point.phone,
    brands: point.brand ? [point.brand] : [],
    formats: point.format ? [point.format] : [],
    status: "disponible",
    note: null,
    quantity: point.maxQuantity ?? null,
    price: null,
    format: point.format,
    brand: point.brand,
    expiresAt: null,
    updatedAt: null,
    updatedBy: null,
    source: null,
    stale: false,
    expired: false,
    disponibiliteId: point.disponibiliteId,
    vendorId: null,
    hasDelivery: point.hasDelivery,
    hasExchange: point.hasExchange,
    hasGasSale: point.hasGasSale,
    deliveryFee: point.deliveryFee ?? null,
    distanceKm: null,
    latitude: null,
    longitude: null,
  }
}

/**
 * Fenêtre de réservation côté client.
 *
 * Enveloppe DisponibiliteReservationModal pour conserver la compatibilité
 * avec les appelants existants (page de détail, page de recherche d'accueil).
 *
 * La création de la réservation est gérée par DisponibiliteReservationModal
 * qui appelle createClientReservation directement. Le rappel onConfirm est
 * conservé pour la rétrocompatibilité mais n'est pas invoqué une seconde fois
 * afin d'éviter toute double création.
 */
export function ReservationModal({
  open,
  onClose,
  point,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  point: PointData | null
  onConfirm: (disponibiliteId: string, quantity: number) => Promise<ReservationResult | void>
}) {
  const item = useMemo(() => mapPointToSearchItem(point), [point])

  const handleClose = useCallback(() => {
    onClose()
  }, [onClose])

  const handleReservationConfirmed = useCallback(
    async (_result: ClientReservationResult) => {
      // La réservation a déjà été créée par DisponibiliteReservationModal.
      // onConfirm n'est pas rappelé ici pour éviter une double création.
      // Ce rappel est conservé uniquement pour la rétrocompatibilité des types.
    },
    []
  )

  if (!open || !item) return null

  return (
    <DisponibiliteReservationModal
      item={item}
      onClose={handleClose}
      onConfirmed={handleReservationConfirmed}
    />
  )
}
