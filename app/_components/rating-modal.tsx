"use client"

import { useState, useCallback } from "react"
import { Star, CheckCircle2, Loader2, AlertCircle } from "lucide-react"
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

  // Mapping des notes vers des descriptions (format : 5/5 : Excellent)
  const ratingDescriptions: Record<number, string> = {
    1: "1/5 : Très insatisfait",
    2: "2/5 : Insatisfait",
    3: "3/5 : Moyen",
    4: "4/5 : Satisfait",
    5: "5/5 : Excellent",
  }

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
        <DialogHeader className="pb-4">
          <DialogTitle className="flex flex-col items-center gap-2">
            <Star className="text-yellow-400 size-5" aria-hidden />
            <span className="text-sm font-medium text-foreground">Évaluer ce point de vente</span>
          </DialogTitle>
          {/* Nom du dépôt centré sur sa propre ligne */}
          <div className="text-center mt-1">
            <span className="font-medium text-foreground">{pointName}</span>
          </div>
          {/* Séparation horizontale sous le nom du dépôt */}
          <hr className="my-2 border-y border-muted/50 w-full" />
          {/* Informations de réservation sur la ligne suivante */}
          <div className="text-center text-sm text-muted-foreground">
            <span>Réservation :</span>
            <code className="px-1.5 py-0.5 bg-muted rounded text-xs">{reservationCode}</code>
          </div>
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
            <div className="text-center">
              <p className="text-sm font-medium text-primary">
                {rating}/5 : {ratingDescriptions[rating].split(" : ")[1]}
              </p>
            </div>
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

        <DialogFooter className="flex flex-col gap-2">
          <Button
            onClick={handleSubmit}
            disabled={rating === 0 || submitting || success}
            type="button"
            className="w-full sm:w-auto bg-primary text-white rounded-md py-2.5 px-4"
          >
            Envoyer mon évaluation
          </Button>
          <Button
            variant="outline"
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={submitting || success}
            className="w-full sm:w-auto rounded-md border border-border py-2.5 px-4"
          >
            Annuler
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