"use client"

import { useCallback, useState } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

interface RejectModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  targetId: string | null
  onConfirm: (reason: string) => Promise<void>
  reason: string
  setReason: (reason: string) => void
  saving: boolean
}

export function RejectModal({
  open,
  onOpenChange,
  targetId,
  onConfirm,
  reason,
  setReason,
  saving,
}: RejectModalProps) {
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (!targetId || !reason.trim()) return
      try {
        await onConfirm(reason.trim())
      } catch {
        // Error handled by caller
      }
    },
    [targetId, reason, onConfirm]
  )

  if (!open) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Refuser la demande</DialogTitle>
          <DialogDescription>
            Un motif de refus est obligatoire pour informer le vendeur.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogDescription className="mb-2">
            Motif du refus
          </DialogDescription>
          <Label htmlFor="reject-reason">Motif</Label>
          <Textarea
            id="reject-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Expliquez pourquoi la demande est refusée…"
            className="min-h-[80px]"
            disabled={saving}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={saving || !reason.trim()}
            >
              {saving ? "Refus en cours…" : "Confirmer le refus"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
