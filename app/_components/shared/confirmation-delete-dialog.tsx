"use client"

import { useState } from "react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AlertTriangle, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

export type ConfirmationDeleteDialogProps = {
  /** Titre de la fenêtre de confirmation */
  title: string
  /** Message expliquant les conséquences de la suppression */
  message: string
  /** Type de confirmation : "name" (saisir nom), "identity" (session), "none" (direct) */
  confirmationType: "name" | "identity" | "none"
  /** Nom de la ressource à comparer (pour confirmationType "name") */
  resourceName?: string
  /** Texte personnalisé du champ de saisie (pour confirmationType "name") */
  inputPlaceholder?: string
  /** Texte personnalisé du bouton de suppression */
  deleteButtonText?: string
  /** Texte personnalisé du bouton d'annulation */
  cancelButtonText?: string
  /** Callback appelé lorsqu'on confirme la suppression */
  onConfirm: (confirmation: string) => Promise<{ success: boolean; message?: string }>
  /** Callback appelé lorsqu'on annule */
  onCancel: () => void
  /** Classe CSS additionnelle */
  className?: string
}

/**
 * Dialogue de confirmation de suppression uniforme sur tous les dashboards GazPoints.
 * 
 * Règles de correspondance du nom :
 * - confirmationType "name" : l'utilisateur doit saisir le nom exact de la ressource.
 *   La comparaison utilise `trim().toLowerCase()` pour ignorer les espaces et la casse.
 * - confirmationType "identity" : pas de champ de saisie, confirmation via session/auth.
 * - confirmationType "none" : suppression immédiate après validation du dialogue.
 */
export function ConfirmationDeleteDialog({
  title,
  message,
  confirmationType,
  resourceName,
  inputPlaceholder,
  deleteButtonText = "Supprimer définitivement",
  cancelButtonText = "Annuler",
  onConfirm,
  onCancel,
  className,
}: ConfirmationDeleteDialogProps) {
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState("")
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleOpenChange = (open: boolean) => {
    if (!open && deleting) {
      return
    }
    setOpen(open)
    if (!open) {
      setConfirmation("")
      setError(null)
    }
  }

  /** Le bouton de suppression est activé uniquement si : pas de suppression en cours,
   *  et pour le type "name" : le nom saisi correspond exactement (trim + toLowerCase). */
  const canConfirm =
    !deleting &&
    (confirmationType !== "name" ||
      (resourceName &&
        confirmation.trim().toLowerCase() === resourceName.trim().toLowerCase()))

  const handleConfirm = async () => {
    if (deleting) return
    setError(null)

    if (confirmationType === "name") {
      if (!confirmation.trim()) {
        setError("Veuillez saisir le nom de confirmation.")
        return
      }
      if (
        resourceName &&
        confirmation.trim().toLowerCase() !== resourceName.trim().toLowerCase()
      ) {
        setError(
          `Le nom saisi ne correspond pas au nom "${resourceName}". Vérifiez l'orthographe.`
        )
        return
      }
    }

    setDeleting(true)
    try {
      const result = await onConfirm(confirmation.trim())
      if (result.success) {
        toast.success(result.message || "Opération effectuée avec succès")
        onCancel()
      } else {
        setError(result.message || "Erreur lors de l'opération")
        toast.error(result.message || "Erreur lors de l'opération")
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur inattendue"
      setError(message)
      toast.error(message)
    } finally {
      setDeleting(false)
    }
  }

  if (!open) return null

  const placeholder =
    inputPlaceholder ||
    (confirmationType === "name"
      ? resourceName
        ? `Tapez "${resourceName}" pour confirmer`
        : "Saisissez le nom de confirmation"
      : confirmationType === "identity"
      ? "Confirmez votre identité"
      : "")

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className={cn("max-w-md", className)}>
        <AlertDialogHeader className="flex flex-col items-center space-y-4 pt-2">
          <div className="flex flex-col items-center space-y-1">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
            <AlertDialogTitle className="text-lg font-semibold text-center">
              {title}
            </AlertDialogTitle>
          </div>
          <div className="w-full space-y-4">
            <p className="text-base text-center text-foreground leading-relaxed">
              {message}
            </p>
            {confirmationType === "name" && resourceName && (
              <div className="relative flex items-start gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive">
                <AlertTriangle className="size-5 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-medium">Cette action est irréversible.</p>
                  <p className="text-sm text-muted-foreground">
                    Vous allez supprimer définitivement cette ressource.
                  </p>
                </div>
              </div>
            )}
            {confirmationType === "name" && (
              <div className="space-y-3 mt-2">
                <div className="relative">
                  <Input
                    value={confirmation}
                    onChange={(e) => {
                      setConfirmation(e.target.value)
                      setError(null)
                    }}
                    placeholder={placeholder}
                    className="font-mono text-center"
                    autoFocus
                    disabled={deleting}
                    aria-label="Confirmation du nom"
                  />
                  {error && (
                    <p className="text-sm text-destructive flex items-center gap-1.5" role="alert">
                      <AlertTriangle className="size-3.5" aria-hidden="true" />
                      {error}
                    </p>
                  )}
                </div>
              </div>
            )}
            {confirmationType === "identity" && (
              <p className="text-sm text-muted-foreground text-center">
                Cette action sera effectuée sur votre compte authentifié.
              </p>
            )}
          </div>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col-reverse sm:flex-row justify-end gap-2 pt-4 border-t border-border">
          <AlertDialogCancel
            onClick={() => {
              if (!deleting) {
                setOpen(false)
                setConfirmation("")
                setError(null)
                onCancel()
              }
            }}
            disabled={deleting}
            className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50 transition-colors"
          >
            {cancelButtonText}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={!canConfirm || deleting}
            className="w-full sm:w-auto px-6 py-2.5 text-sm font-semibold text-white bg-destructive hover:bg-destructive/90 focus:outline-none focus:ring-2 focus:ring-destructive focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {deleting ? (
              <>
                <span className="animate-spin mr-2" aria-hidden="true">⏳</span>
                Suppression en cours...
              </>
            ) : (
              <>
                <Trash2 className="size-4 mr-2" aria-hidden />
                {deleteButtonText}
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}