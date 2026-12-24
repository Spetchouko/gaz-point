"use client"

import { Info, MapPin, Shield } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { availabilityBadgeClass, availabilityLabel } from "@/lib/gaz"
import type { AvailabilityStatus } from "@/db/schema"

export type ResultatRechercheCardProps = {
  id: string
  name: string
  district: string
  address: string
  phone?: string | null
  brand: string | null
  format: string | null
  status: AvailabilityStatus | null | string
  disponibiliteId: string
  /** Indique si l'utilisateur connecté est le propriétaire de ce point de vente. */
  isOwnPoint?: boolean
  onVoirDisponibilite?: () => void
  onReserver?: () => void
  className?: string
}

export function ResultatRechercheCard({
  id,
  name,
  district,
  address,
  brand,
  format,
  status,
  disponibiliteId,
  isOwnPoint = false,
  onVoirDisponibilite,
  onReserver,
  className,
}: ResultatRechercheCardProps) {
  const statusValue = typeof status === "string" ? status : "indisponible"
  const statusKey = statusValue as AvailabilityStatus
  const statusLabel =
    availabilityLabel[statusKey] ??
    (statusValue === "a_confirmer" ? "À confirmer" : "Indisponible")
  const isDisponible = statusValue === "disponible" && Boolean(disponibiliteId)

  const localisation = [district, address]
    .filter((part) => Boolean(part && part.trim()))
    .join(" — ")

  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={`Voir la disponibilité de ${name}`}
      className={cn(
        "border border-border rounded-xl bg-card shadow-sm hover:shadow-md transition-all duration-200 group cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
      onClick={onVoirDisponibilite}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          onVoirDisponibilite?.()
        }
      }}
    >
      <CardContent className="flex flex-col gap-2.5 p-4">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-semibold text-foreground">
            {name}
          </p>
          <Badge
            variant="outline"
            className={cn(
              "shrink-0 whitespace-nowrap",
              availabilityBadgeClass[statusKey]
            )}
          >
            {statusLabel}
          </Badge>
        </div>

        {(brand || format) && (
          <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
            <span className="min-w-0 truncate font-medium text-foreground">
              {brand ?? ""}
            </span>
            <span className="shrink-0 text-right text-muted-foreground">
              {format ?? ""}
            </span>
          </div>
        )}

        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            {localisation || "Localisation non renseignée"}
          </span>
        </div>

        <Separator className="my-0.5" />

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Voir la disponibilité de ${name}`}
            className="h-10 w-full min-w-0 px-2 text-center text-xs leading-tight"
            onClick={(event) => {
              event.stopPropagation()
              onVoirDisponibilite?.()
            }}
          >
            Voir disponibilité
          </Button>
          {isDisponible && isOwnPoint ? (
            <div className="flex items-center justify-center rounded-lg border border-border bg-muted/50 px-2 text-xs text-muted-foreground">
              <Info className="size-3" aria-hidden />
              <span className="whitespace-nowrap">Réservation interdite</span>
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              aria-label={`Réserver une disponibilité de ${name}`}
              disabled={!isDisponible || isOwnPoint}
              className={cn(
                "h-10 w-full min-w-0 px-2 text-center text-xs leading-tight",
                (!isDisponible || isOwnPoint) &&
                  "opacity-50 cursor-not-allowed pointer-events-none"
              )}
              onClick={(event) => {
                event.stopPropagation()
                onReserver?.()
              }}
            >
              <Shield className="size-3 mr-1" aria-hidden />
              Réserver
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
