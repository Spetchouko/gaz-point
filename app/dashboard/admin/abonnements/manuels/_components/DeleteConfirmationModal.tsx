"use client"

import { useCallback } from "react"
import { X, AlertTriangle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

interface DeleteConfirmationModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  targetId: string | null
  targetLabel: string
  targetStatus: string
  targetAmount: string
  targetVendor: string
  onConfirm: (id: string) => Promise<void>
  deleting: boolean
}

export function DeleteConfirmationModal({
  open,
  onOpenChange,
  targetId,
  targetLabel,
  targetStatus,
  targetAmount,
  targetVendor,
  onConfirm,
  deleting,
}: DeleteConfirmationModalProps) {
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (!targetId) return
      try {
        await onConfirm(targetId)
      } catch {
        // Error handled by caller
      }
    },
    [targetId, onConfirm]
  )

  const statusVariant = (status: string) => {
    switch (status) {
      case "approved": return "default"
      case "pending": return "outline"
      case "rejected": return "destructive"
      case "expired": return "secondary"
      default: return "outline"
    }
  }

  const statusLabel = (status: string) => {
    switch (status) {
      case "pending": return "En attente"
      case "approved": return "Validé"
      case "rejected": return "Refusé"
      case "expired": return "Expiré"
      default: return status
    }
  }

  if (!open) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Supprimer la demande d'abonnement</DialogTitle>
          <DialogDescription>
            Cette action est irréversible. La demande et son historique
            d'événements seront définitivement supprimés. Le compte vendeur
            et les autres abonnements ne sont pas impactés.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-4">
          <div className="rounded-lg border p-3 bg-muted/50">
            <div className="flex items-start gap-3">
              <AlertTriangle className="size-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium text-foreground">
                  {targetLabel} #{(targetId ?? "").slice(0, 8)}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  Vendeur : {targetVendor}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  Montant : {targetAmount}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  Statut :{" "}
                  <Badge variant={statusVariant(targetStatus)}>
                    {statusLabel(targetStatus)}
                  </Badge>
                </p>
              </div>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Êtes-vous sûr de vouloir supprimer cet enregistrement ?
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={deleting}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" />
                  Suppression en cours…
                </>
              ) : (
                <>
                  <X className="size-4 mr-2" />
                  Confirmer la suppression
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
