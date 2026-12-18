"use client"

import { useCallback } from "react"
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

interface InfoModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  targetId: string | null
  onConfirm: (note: string) => Promise<void>
  note: string
  setNote: (note: string) => void
  saving: boolean
}

export function InfoModal({
  open,
  onOpenChange,
  targetId,
  onConfirm,
  note,
  setNote,
  saving,
}: InfoModalProps) {
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (!targetId || !note.trim()) return
      try {
        await onConfirm(note.trim())
      } catch {
        // Error handled by caller
      }
    },
    [targetId, note, onConfirm]
  )

  if (!open) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Demander des informations</DialogTitle>
          <DialogDescription>
            Précisez les informations complémentaires attendues du vendeur.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Label htmlFor="info-note">Note pour le vendeur</Label>
          <Textarea
            id="info-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Détaillez les documents ou précisions requises…"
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
              variant="default"
              disabled={saving || !note.trim()}
            >
              {saving ? "Envoi en cours…" : "Envoyer la demande"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
