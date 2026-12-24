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
import { requestJson } from "@/lib/client-request"
import { cn } from "@/lib/utils"
import type { VendorDepotDto } from "@/lib/vendor-dashboard"

interface DepotDeleteDialogProps {
  /** Point de vente à supprimer */
  depot: VendorDepotDto | null
  /** Si le dialogue est ouvert */
  open: boolean
  /** Callback quand le dialogue se ferme */
  onOpenChange: (open: boolean) => void
  /** Callback après suppression réussie */
  onSuccess: () => void
  /** Fonction de suppression personnalisée (pour admin par exemple) */
  onDelete?: (depotId: string) => Promise<{ success: boolean; message?: string; error?: string }>
  /** Texte personnalisé pour le bouton de suppression */
  deleteButtonText?: string
  /** Classe CSS additionnelle pour le contenu */
  className?: string
  /** Texte de confirmation personnalisé */
  confirmText?: string
  /** Afficher le champ de saisie du nom pour confirmation */
  requireNameConfirmation?: boolean
}

const LIST_HREF = "/dashboard/depot/points"

export function DepotDeleteDialog({
  depot,
  open,
  onOpenChange,
  onSuccess,
  onDelete,
  deleteButtonText = "Supprimer définitivement",
  className,
  confirmText = 'Tapez "{name}" pour confirmer',
  requireNameConfirmation = true,
}: DepotDeleteDialogProps) {
  const [deleteConfirmName, setDeleteConfirmName] = useState("")
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const handleClose = () => {
    onOpenChange(false)
    setDeleteConfirmName("")
    setDeleteError(null)
  }

  const handleDelete = async () => {
    if (!depot) return

    if (requireNameConfirmation && deleteConfirmName.trim().toLowerCase() !== depot.name.trim().toLowerCase()) {
      setDeleteError("Le nom saisi ne correspond pas au nom du point de vente. Vérifiez l'orthographe.")
      return
    }

    setDeleting(true)
    setDeleteError(null)

    try {
      let response: { success: boolean; message?: string; error?: string }

      if (onDelete) {
        // Utiliser la fonction de suppression personnalisée (ex: API admin)
        response = await onDelete(depot.id)
      } else {
        // API vendeur par défaut
        const apiResponse = await requestJson<{ success: boolean; message: string; deleted: unknown } | { error: string }>(
          `/api/depot/${depot.id}`,
          { method: "DELETE", credentials: "include" }
        )
        response = "success" in apiResponse
          ? { success: apiResponse.success, message: apiResponse.message }
          : { success: false, error: apiResponse.error }
      }

      if (response.success) {
        toast.success(response.message || "Point de vente supprimé avec succès")
        handleClose()
        onSuccess()
      } else {
        setDeleteError(response.error || "Erreur lors de la suppression")
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors de la suppression"
      setDeleteError(message)
    } finally {
      setDeleting(false)
    }
  }

  if (!depot) return null

  const placeholderText = confirmText.replace("{name}", depot.name)

  return (
    <AlertDialog open={open} onOpenChange={handleClose}>
      <AlertDialogContent className={cn("max-w-md", className)}>
        <AlertDialogHeader className="flex flex-col items-center space-y-4 pt-2">
          <div className="flex flex-col items-center space-y-1">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
            <AlertDialogTitle className="text-lg font-semibold text-center">
              Supprimer le point de vente
            </AlertDialogTitle>
          </div>
          <div className="w-full space-y-4">
            <p className="text-base text-center text-foreground leading-relaxed">
              Ce point de vente sera définitivement supprimé.
            </p>
            <div className="relative flex items-start gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive">
              <AlertTriangle className="size-5 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium">Cette action est irréversible.</p>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground text-center">
                Seront également supprimés :
              </p>
              <ul className="flex flex-wrap items-center justify-start gap-x-6 gap-y-2 text-sm text-foreground">
                <li className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-current shrink-0"></span>
                  <span className="whitespace-nowrap">Les services</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-current shrink-0"></span>
                  <span className="whitespace-nowrap">Les disponibilités</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-current shrink-0"></span>
                  <span className="whitespace-nowrap">Les notations associées à ce point de vente</span>
                </li>
              </ul>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed text-center">
              Les réservations terminées, annulées ou expirées sont conservées pour la traçabilité.
            </p>
          </div>
        </AlertDialogHeader>
        {requireNameConfirmation && (
          <div className="space-y-3 mt-2">
            <div className="relative">
              <Input
                value={deleteConfirmName}
                onChange={(e) => { setDeleteConfirmName(e.target.value); setDeleteError(null); }}
                placeholder={placeholderText}
                className="font-mono text-center"
                autoFocus
                disabled={deleting}
                aria-label="Confirmation du nom du point de vente"
              />
            </div>
            {deleteError && (
              <p className="text-sm text-destructive flex items-center gap-1.5" role="alert">
                <AlertTriangle className="size-3.5" aria-hidden="true" />
                {deleteError}
              </p>
            )}
          </div>
        )}
        <AlertDialogFooter className="flex-col-reverse sm:flex-row justify-end gap-2 pt-4 border-t border-border">
          <AlertDialogCancel
            onClick={handleClose}
            disabled={deleting}
            className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50 transition-colors"
          >
            Annuler
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={deleting || (requireNameConfirmation && deleteConfirmName.trim().toLowerCase() !== depot.name.trim().toLowerCase())}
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