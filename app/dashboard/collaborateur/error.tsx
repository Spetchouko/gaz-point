"use client"

import { useEffect } from "react"
import { Loader2, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function CollaborateurError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("[dashboard-collaborateur] erreur de rendu:", error)
  }, [error])

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold text-foreground">
        Votre espace collaborateur n&apos;a pas pu s&apos;afficher
      </h1>
      <div className="p-4 rounded-lg border border-destructive/25 bg-card">
        <p className="text-sm text-muted-foreground">
          Une erreur est survenue pendant le chargement. Réessayez ; si le problème persiste,
          vérifiez les journaux serveur.
        </p>
        {error.digest ? (
          <p className="mt-2 text-xs text-muted-foreground">Référence : {error.digest}</p>
        ) : null}
      </div>
      <button
        type="button"
        className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        onClick={reset}
      >
        Réinitialiser cette page
      </button>
    </div>
  )
}