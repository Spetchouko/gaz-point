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
  /** Nom complet de l'utilisateur (pour comparaison client-side optionnelle) */
  userName?: string | null
  /**
   * Lorsque true (client/vendor), le nom complet doit être saisi pour activer la
   * suppression. Lorsque false (admin), l'ancien comportement est conservé.
   */
  requireNameConfirmation?: boolean
}

export function DeleteAccountCard({
  email,
  userName,
  requireNameConfirmation = false,
}: DeleteAccountCardProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState("")
  const [deleting, setDeleting] = useState(false)
  const [serverError, setServerError] = useState("")
  const [clientError, setClientError] = useState("")

  /** Le bouton est activé si : pas de suppression en cours,
   *  et (pas de confirmation requise OU le nom saisi correspond à userName si fourni). */
  const canDelete =
    !deleting &&
    (!requireNameConfirmation ||
      (confirmation.trim().length > 0 &&
        (!userName ||
          confirmation.trim().toLowerCase() === userName.trim().toLowerCase())))

  const handleDelete = async () => {
    if (!canDelete) return
    setDeleting(true)
    setServerError("")
    setClientError("")
    try {
      const res = await fetch("/api/user/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: confirmation.trim() }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
      }
      if (!res.ok) {
        throw new Error(data.error || "Impossible de supprimer le compte")
      }

      toast.success("Votre compte GazPoints a été supprimé avec succès.")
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
      const message =
        error instanceof Error ? error.message : "Erreur lors de la suppression du compte"
      setServerError(message)
      toast.error(message)
    } finally {
      setDeleting(false)
    }
  }

  const handleConfirmationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setConfirmation(e.target.value)
    setServerError("")
    setClientError("")

    if (requireNameConfirmation && userName) {
      if (
        e.target.value.trim().toLowerCase() !== userName.trim().toLowerCase()
      ) {
        setClientError(
          "Le nom saisi ne correspond pas au nom enregistré sur votre compte."
        )
      }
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

        <AlertDialog
          open={open}
          onOpenChange={(next) => {
            if (!deleting) {
              setOpen(next)
              if (!next) {
                setConfirmation("")
                setServerError("")
                setClientError("")
              }
            }
          }}
        >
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
              <AlertDialogTitle>Supprimer définitivement mon compte ?</AlertDialogTitle>
              <AlertDialogDescription>
                Attention ! La suppression de votre compte GazPoints est définitive. Vous perdrez
                l'accès à votre espace personnel ainsi qu'à vos informations et à l'historique
                associé à votre compte. Vos réservations, vos données personnelles et les autres
                éléments associés seront supprimés ou traités conformément aux obligations légales
                applicables. Cette opération ne pourra pas être annulée.
              </AlertDialogDescription>
            </AlertDialogHeader>

            <div className="space-y-2">
              <Label htmlFor="delete-account-name">
                Confirmez votre identité en saisissant votre nom complet.
              </Label>
              <Input
                id="delete-account-name"
                value={confirmation}
                onChange={handleConfirmationChange}
                placeholder={userName ? userName : "Nom complet"}
                autoComplete="off"
                disabled={deleting}
              />
              {clientError && (
                <p className="text-sm text-destructive">{clientError}</p>
              )}
              {serverError && (
                <p className="text-sm text-destructive">{serverError}</p>
              )}
            </div>

            <AlertDialogFooter>
              <AlertDialogCancel
                type="button"
                disabled={deleting}
                onClick={() => {
                  if (!deleting) {
                    setOpen(false)
                    setConfirmation("")
                    setServerError("")
                    setClientError("")
                  }
                }}
              >
                Annuler
              </AlertDialogCancel>
              <AlertDialogAction
                type="button"
                onClick={handleDelete}
                disabled={!canDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? "Suppression en cours…" : "Supprimer définitivement mon compte"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}