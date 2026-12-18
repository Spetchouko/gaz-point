"use client"

import { useRouter } from "next/navigation"
import { Info, MapPin, Package, RotateCcw, Truck, Star } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { availabilityBadgeClass, formatPrice } from "@/lib/gaz"
import type { AvailabilityStatus } from "@/db/schema"
import { AverageRating } from "@/app/_components/star-rating"

export type ResultatRechercheCardProps = {
  id: string
  name: string
  district: string
  address: string
  brand: string | null
  format: string | null
  status: AvailabilityStatus | null | string
  disponibiliteId: string
  // Identifiant du vendeur propriétaire du point de vente (pour la règle métier
  // : un vendeur ne peut pas réserver sa propre disponibilité).
  vendorId?: string | null
  // Indique si l'utilisateur connecté est le propriétaire de ce point de vente.
  isOwnPoint?: boolean
  // Services proposés par le point (affichés quand aucune dispo n'est disponible)
  hasDelivery?: boolean
  hasExchange?: boolean
  hasGasSale?: boolean
  deliveryFee?: number | null
  // Rating fields
  ratingAverage?: number | null
  ratingCount?: number
  badge?: "none" | "evalue" | "recommande" | "excellent"
  onReserver?: () => void
  onVoirDisponibilite?: () => void
  className?: string
}

// Traduction de la moyenne en mention qualitative
function getRatingLabel(average: number): string {
  if (average >= 4.5) return "Excellent"
  if (average >= 4) return "Satisfait"
  if (average >= 3) return "Moyen"
  if (average >= 2) return "Insatisfait"
  return "Non satisfait"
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
  vendorId,
  isOwnPoint = false,
  hasDelivery = false,
  hasExchange = false,
  hasGasSale = false,
  deliveryFee = null,
  ratingAverage,
  ratingCount,
  badge,
  onReserver,
  onVoirDisponibilite,
  className,
}: ResultatRechercheCardProps) {
  const router = useRouter()

  // Traduction des statuts AvailabilityStatus vers les libellés cartes.
  // Ordre de priorité : disponible > a_confirmer > indisponible
  const statusValue = typeof status === "string" ? status : "indisponible"
  const statusKey: AvailabilityStatus = statusValue as AvailabilityStatus
  const statusLabel =
    statusKey === "disponible"
      ? "Disponible"
      : statusKey === "a_confirmer"
      ? "À confirmer"
      : "Indisponible"

  const localisation = [district, address]
    .filter((part) => Boolean(part && part.trim()))
    .join(" — ")

  const handleCardClick = () => {
    if (onVoirDisponibilite) {
      onVoirDisponibilite()
    } else {
      // Comportement historique sur la page d'accueil, sans fenêtre superposée.
      router.push(`/disponibilite/${disponibiliteId}`)
    }
  }

  const handleReserverClick = (event: React.MouseEvent) => {
    event.stopPropagation()
    if (onReserver) {
      onReserver()
    } else {
      router.push(`/disponibilite/${disponibiliteId}`)
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      handleCardClick()
    }
  }

  // Contenu du bas de la carte : boutons si dispo, sinon liste des services
  const bottomContent =
    disponibiliteId ? (
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10 w-full min-w-0 px-2 text-center text-xs leading-tight"
          onClick={(event) => {
            event.stopPropagation()
            handleCardClick()
          }}
        >
          Voir disponibilité
        </Button>
        {isOwnPoint ? (
          <div className="flex items-center justify-center rounded-lg border border-border bg-muted/50 px-2 text-xs text-muted-foreground">
            <Info className="size-3" aria-hidden />
            <span className="whitespace-nowrap">Réservation interdite</span>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            className="h-10 w-full min-w-0 px-2 text-center text-xs leading-tight"
            onClick={handleReserverClick}
          >
            Réserver
          </Button>
        )}
      </div>
    ) : (
      <div className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Services proposés
        </p>
        <div className="space-y-1">
          {hasDelivery && (
            <p className="text-xs flex items-center gap-1.5 text-foreground">
              <Truck className="size-3.5 shrink-0 text-primary" /> Livraison à domicile
              {deliveryFee != null && deliveryFee > 0 && (
                <span className="ml-2 text-xs font-semibold text-primary">
                  · {formatPrice(deliveryFee)} FCFA
                </span>
              )}
            </p>
          )}
          {hasExchange && (
            <p className="text-xs flex items-center gap-1.5 text-foreground">
              <RotateCcw className="size-3.5 shrink-0 text-primary" /> Échange de bouteille
            </p>
          )}
          {hasGasSale && (
            <p className="text-xs flex items-center gap-1.5 text-foreground">
              <Package className="size-3.5 shrink-0 text-primary" /> Vente de bouteille chargée
            </p>
          )}
          {!hasDelivery && !hasExchange && !hasGasSale && (
            <p className="text-xs text-muted-foreground italic">
              Aucun service renseigné
            </p>
          )}
        </div>
      </div>
    )

  return (
    <Card
      key={id}
      role="button"
      tabIndex={0}
      aria-label={`Voir la disponibilité de ${name}`}
      className={cn(
        "border border-border rounded-xl bg-card shadow-sm hover:shadow-md transition-all duration-200 group cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      onClick={handleCardClick}
      onKeyDown={handleKeyDown}
    >
      <CardContent className="flex flex-col gap-2.5 p-4">
        {/* LIGNE 1 — nom du dépôt à gauche, statut à droite */}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-semibold text-foreground">
            {name}
          </p>
          <Badge
            variant="outline"
            className={cn(
              "shrink-0 whitespace-nowrap",
              availabilityBadgeClass[statusKey],
            )}
          >
            {statusLabel}
          </Badge>
        </div>

        {/* Note du point de vente */}
        {(ratingAverage !== null && ratingAverage !== undefined && (ratingCount ?? 0) > 0) && (
          <div className="flex items-center gap-2 text-sm">
            <Star className="size-3.5 text-green-500" aria-hidden />
            <span className="font-medium text-foreground">
              {ratingAverage / 100}
            </span>
            <span className="text-muted-foreground/80">·</span>
            <span>
              {getRatingLabel(ratingAverage / 100)}{(ratingCount ?? 0) > 1 ? ` (${
                ratingCount ?? 0
              } avis)` : `${ratingCount ?? 0} avis`}
            </span>
          </div>
        )}

        {/* LIGNE 2 — marque à gauche, grammage à droite, uniquement si renseignés */}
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

        {/* LIGNE 3 — localisation avec icône de position */}
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            {localisation || "Localisation non renseignée"}
          </span>
        </div>

        <Separator className="my-0.5" />

        {bottomContent}
      </CardContent>
    </Card>
  )
}
