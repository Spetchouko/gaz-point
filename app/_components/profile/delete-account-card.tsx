"use client"

import { useState } from "react"
import { AlertTriangle, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

type DeleteAccountCardProps = {
  email?: string | null
}

export function DeleteAccountCard({ email }: DeleteAccountCardProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState("")
  const [deleting, setDeleting] = useState(false)

  const expected = "SUPPRIMER"
  const canDelete = confirmation.trim().toUpperCase() === expected && !deleting

  const handleDelete = async () => {
    if (!canDelete) return
    setDeleting(true)
    try {
      const res = await fetch("/api/user/account", { method: "DELETE" })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(data.error || "Impossible de supprimer le compte")
      }

      toast.success("Votre compte a été supprimé")
      setOpen(false)
      // Best effort local sign-out/cleanup; server already revoked session.
      try {
        await authClient.signOut()
      } catch {
        // ignore
      }
      router.replace("/")
      router.refresh()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erreur lors de la suppression du compte"
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Card className="border-destructive/30 shadow-sm rounded-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="size-5" aria-hidden="true" />
          Supprimer le compte
        </CardTitle>
        <CardDescription>
          Cette action est définitive. Votre compte et vos données personnelles associées seront supprimés.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Avant de continuer, assurez-vous de ne plus avoir besoin de cet accès.
          {email ? (
            <> Compte concerné : <span className="font-medium text-foreground">{email}</span>.</>
          ) : null}
        </p>

        <AlertDialog open={open} onOpenChange={(next) => { if (!deleting) { setOpen(next); if (!next) setConfirmation("") } }}>
          <AlertDialogTrigger
            render={
              <Button variant="destructive" type="button" className="w-full sm:w-auto">
                <Trash2 className="size-4 mr-2" aria-hidden="true" />
                Supprimer mon compte
              </Button>
            }
          />
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirmer la suppression du compte</AlertDialogTitle>
              <AlertDialogDescription>
                Cette action est irréversible. Pour confirmer, saisissez <span className="font-semibold text-foreground">{expected}</span>.
              </AlertDialogDescription>
            </AlertDialogHeader>

            <div className="space-y-2">
              <Label htmlFor="delete-account-confirmation">Confirmation</Label>
              <Input
                id="delete-account-confirmation"
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                placeholder={expected}
                autoComplete="off"
                disabled={deleting}
              />
            </div>

            <AlertDialogFooter>
              <AlertDialogCancel
                type="button"
                disabled={deleting}
                onClick={() => { if (!deleting) { setOpen(false); setConfirmation("") } }}
              >
                Annuler
              </AlertDialogCancel>
              <AlertDialogAction
                type="button"
                onClick={handleDelete}
                disabled={!canDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? "Suppression..." : "Supprimer définitivement"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}
