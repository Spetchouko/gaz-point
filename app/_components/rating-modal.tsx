"use client"

import { useState, useCallback } from "react"
import { Star, CheckCircle2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { StarRating } from "@/app/_components/star-rating"
import { requestJson } from "@/lib/client-request"
import { toast } from "sonner"

interface RatingModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pointId: string
  pointName: string
  reservationId: string
  reservationCode: string
  /** Clé pour forcer le reset du modal quand elle change */
  resetKey?: number
}

export function RatingModal({
  open,
  onOpenChange,
  pointId,
  pointName,
  reservationId,
  reservationCode,
  resetKey = 0,
}: RatingModalProps) {
  const [rating, setRating] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  // Reset state when resetKey changes (via parent component)
  // This avoids the useEffect setState lint warning

  const handleSubmit = async () => {
    if (rating === 0) {
      setError("Veuillez sélectionner une note")
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const response = await requestJson<{
        ok: boolean
        message: string
        rating: { rating: number; average: number; count: number; badge: string }
      }>("/api/rating/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pointId, reservationId, rating }),
      })

      if (!response.ok) {
        throw new Error(response.message ?? "Erreur lors de l'envoi")
      }

      setSuccess(true)
      toast.success("Merci pour votre évaluation !")

      // Fermer après un court délai pour montrer la confirmation
      setTimeout(() => {
        onOpenChange(false)
      }, 1500)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'envoi")
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) return null

  // Use resetKey to force remount when parent wants to reset state
  return (
    <Dialog key={resetKey} open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Star className="text-yellow-400 size-5" aria-hidden />
            Évaluer ce point de vente
          </DialogTitle>
          <DialogDescription>
            <p className="font-medium">{pointName}</p>
            <p className="text-sm text-muted-foreground mt-1">
              Réservation <code className="px-1.5 py-0.5 bg-muted rounded text-xs">{reservationCode}</code>
            </p>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <p className="text-center text-sm text-muted-foreground">
            Comment évaluez-vous votre expérience chez <strong>{pointName}</strong> ?
          </p>

          <div className="flex justify-center">
            <StarRating
              value={rating}
              onChange={setRating}
              size="lg"
              interactive={!submitting && !success}
              showValue={true}
              ariaLabel="Note sur 5 étoiles"
            />
          </div>

          {rating > 0 && (
            <p className="text-center text-sm text-primary font-medium">
              {rating} étoile{rating > 1 ? "s" : ""} sur 5
            </p>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
              <AlertCircle className="size-4 shrink-0" />
              {error}
            </div>
          )}

          {success && (
            <div className="flex flex-col items-center gap-3 rounded-lg bg-green-50 border border-green-200 p-4 text-center animate-in zoom-in-95">
              <CheckCircle2 className="size-10 text-green-600" aria-hidden />
              <p className="font-medium text-green-800">Merci pour votre évaluation !</p>
              <p className="text-sm text-green-700">
                Votre note a été enregistrée et la moyenne du point de vente a été mise à jour.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting || success}
          >
            {success ? "Fermer" : "Annuler"}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={rating === 0 || submitting || success}
            className="flex-1"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin mr-2" />
                Envoi en cours…
              </>
            ) : success ? (
              "Fermer"
            ) : (
              "Envoyer mon évaluation"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Hook pour gérer l'affichage conditionnel de la modal de notation */
export function useRatingPrompt() {
  const [shouldShow, setShouldShow] = useState(false)
  const [modalProps, setModalProps] = useState<RatingModalProps | null>(null)

  const promptRating = useCallback((props: RatingModalProps) => {
    setModalProps(props)
    setShouldShow(true)
  }, [])

  const closeRating = useCallback(() => {
    setShouldShow(false)
    setModalProps(null)
  }, [])

  return {
    shouldShow,
    modalProps,
    promptRating,
    closeRating,
  }
}

// Import AlertCircle for error display
import { AlertCircle } from "lucide-react"