"use client"

import { useEffect, useState } from "react"
import {
  MapPin,
  Phone,
  CalendarDays,
  Store,
  ChevronRight,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import type { VendorDepotDto } from "@/lib/vendor-dashboard"

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
})

function formatDate(value: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : `${dateFormatter.format(date)} UTC`
}

type DepotDetailPanelProps = {
  depotId: string
  onClose: () => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
}

export function DepotDetailPanel({
  depotId,
  onClose,
  onEdit,
  onDelete,
}: DepotDetailPanelProps) {
  const [depot, setDepot] = useState<VendorDepotDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        const response = await fetch(`/api/depot/${depotId}`, {
          headers: { Accept: "application/json" },
        })
        if (!response.ok) {
          throw new Error("Point de vente introuvable")
        }
        const data = await response.json()
        if (cancelled) return
        const point = data.point as VendorDepotDto
        setDepot(point)
        setError(null)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : "Erreur lors du chargement")
        toast.error("Impossible de charger les détails du point de vente")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [depotId])

  if (loading && !depot) {
    return null
  }

  if (error && !depot) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="w-full max-w-md max-h-[calc(100dvh-2rem)]">
          <DialogHeader>
            <DialogTitle>Erreur</DialogTitle>
          </DialogHeader>
          <CardContent className="p-4">{error}</CardContent>
          <Button variant="outline" size="sm" onClick={onClose}>
            Fermer
          </Button>
        </DialogContent>
      </Dialog>
    )
  }

  if (!depot) return null

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-full max-w-[560px] max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{depot.name}</DialogTitle>
          <DialogDescription>
            {depot.district} {depot.address ? `· ${depot.address}` : ""}
          </DialogDescription>
        </DialogHeader>
        <CardContent className="p-4 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground">{depot.name}</p>
              <p className="text-xs text-muted-foreground">
                {depot.district}
              </p>
            </div>
            <Badge
              variant="outline"
              className={cn(
                depot.isActive
                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600"
                  : "border-border bg-muted text-muted-foreground"
              )}
            >
              {depot.isActive ? "Actif" : "Inactif"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 items-center gap-2">
              <Phone className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 break-words text-sm text-muted-foreground">{depot.phone || "Non renseigné"}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="size-4 text-muted-foreground" aria-hidden />
              <span className="text-sm text-muted-foreground">{depot.district}</span>
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
              <span className="text-sm text-muted-foreground">Créé le {formatDate(depot.createdAt)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Store className="size-4 text-muted-foreground" aria-hidden />
              <span className="text-sm text-muted-foreground">{depot.availableCount ?? 0} disponibilité{depot.availableCount !== 1 ? "s" : ""}</span>
            </div>
          </div>

          {depot.address && (
            <div className="pt-2 border-t border-border/60">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Adresse
              </p>
              <p className="mt-1 text-sm text-foreground line-clamp-2">{depot.address}</p>
            </div>
          )}
        </CardContent>

        <div className="mt-auto flex flex-col gap-2 p-4 border-t border-border/70">
          <Button
            size="sm"
            onClick={() => onEdit(depot.id)}
            disabled={loading}
            className="flex min-h-11 w-full items-center justify-center gap-2 sm:min-h-9"
          >
            <ChevronRight className="size-4" aria-hidden />
            Modifier le point de vente
          </Button>
          <Button
            size="sm"
            variant="destructive"
            onClick={() => onDelete(depot.id)}
            disabled={loading}
            className="flex min-h-11 w-full items-center justify-center gap-2 sm:min-h-9"
          >
            <Trash2 className="size-4" aria-hidden />
            Supprimer le point de vente
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onClose}
            className="min-h-11 w-full sm:min-h-9"
          >
            Fermer
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
