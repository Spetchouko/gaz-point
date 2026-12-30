"use client"

import { useCallback } from "react"
import type { SearchResultItem } from "@/lib/search-service"
import type { ClientReservationResult } from "@/lib/client-reservation"
import {
  type DisponibiliteOverlayStep,
} from "@/lib/disponibilite-overlay"
import DisponibiliteDetailModal from "@/app/_components/disponibilite-detail-modal"
import DisponibiliteReservationModal from "@/app/_components/disponibilite-reservation-modal"

type DisponibiliteModalProps = {
  item: SearchResultItem
  step: DisponibiliteOverlayStep
  quantity: number
  onStepChange: (step: DisponibiliteOverlayStep) => void
  onQuantityChange: (quantity: number) => void
  onClose: () => void
}

/**
 * Fenêtre de disponibilité côté client.
 *
 * Orchestre la navigation entre deux vues sans empilement de modales :
 * 1. Détail de la disponibilité (DisponibiliteDetailModal)
 * 2. Réservation (DisponibiliteReservationModal)
 *
 * Le contexte de la disponibilité sélectionnée est conservé durant tout le
 * parcours. L'état de quantité est géré par la modale de réservation.
 *
 * Les props `quantity` et `onQuantityChange` sont conservées pour la
 * rétrocompatibilité avec les appelants existants.
 */
export default function DisponibiliteModal({
  item,
  step,
  onStepChange,
  onClose,
}: DisponibiliteModalProps) {
  const isReservableStep =
    step === "situation" ||
    step === "selection" ||
    step === "confirmation"

  const handleDetailReserve = useCallback(() => {
    onStepChange("situation")
  }, [onStepChange])

  const handleReservationClose = useCallback(() => {
    onClose()
  }, [onClose])

  const handleReservationConfirmed = useCallback(
    (_result: ClientReservationResult) => {
      // L'étape confirmation est gérée par DisponibiliteReservationModal en interne.
      // Rien de supplémentaire à faire ici : le composant affiche l'écran de succès.
    },
    []
  )

  return (
    <>
      {step === "details" && (
        <DisponibiliteDetailModal
          item={item}
          onClose={onClose}
          onReserve={handleDetailReserve}
        />
      )}

      {isReservableStep && (
        <DisponibiliteReservationModal
          item={item}
          onClose={handleReservationClose}
          onConfirmed={handleReservationConfirmed}
        />
      )}
    </>
  )
}
