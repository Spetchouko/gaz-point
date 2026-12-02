"use client"

import { useEffect, useState } from "react"
import { X, Loader2, CreditCard, AlertCircle, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

interface PaymentModalProps {
  open: boolean
  onClose: () => void
  onSubmit: (data: { username: string; password: string }) => Promise<void>
  isLoading?: boolean
  error?: string | null
}

export function PaymentModal({
  open,
  onClose,
  onSubmit,
  isLoading = false,
  error = null,
}: PaymentModalProps) {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [localError, setLocalError] = useState(error)

  useEffect(() => {
    setLocalError(error)
  }, [error])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLocalError(null)
    if (!username.trim() || !password.trim()) {
      setLocalError("Veuillez remplir tous les champs")
      return
    }
    await onSubmit({ username: username.trim(), password: password.trim() })
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="text-lg font-semibold">Paiement de l'abonnement</DialogTitle>
            <button
              type="button"
              onClick={onClose}
              className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              aria-label="Fermer"
            >
              <X className="size-4" />
            </button>
          </div>
          <DialogDescription className="mt-2 text-sm">
            Connectez-vous à votre compte Campay pour autoriser le paiement de 5 000 FCFA.
            Vous serez redirigé vers l'interface de paiement Mobile Money (MTN MoMo / Orange Money).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          {localError && (
            <div
              className="mb-4 flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive"
              role="alert"
            >
              <AlertCircle className="size-4 shrink-0" />
              <span>{localError}</span>
            </div>
          )}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-sm font-medium">
                Nom d'utilisateur Campay
              </Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Votre identifiant Campay"
                disabled={isLoading}
                autoComplete="username"
                className="text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-medium">
                Mot de passe Campay
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Votre mot de passe Campay"
                disabled={isLoading}
                autoComplete="current-password"
                className="text-sm"
              />
            </div>
          </div>
          <DialogFooter className="flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
              className="w-full sm:w-auto"
            >
              Annuler
            </Button>
            <Button type="submit" disabled={isLoading} className="w-full sm:w-auto gap-2">
              {isLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Initialisation…
                </>
              ) : (
                <>
                  <CreditCard className="size-4" />
                  Payer mon abonnement
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Vos identifiants Campay ne sont pas stockés. Ils servent uniquement à initialiser le paiement.
        </p>
      </DialogContent>
    </Dialog>
  )
}