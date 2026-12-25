"use client"

import { MapPin, Package, Phone, RotateCcw, Star } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { formatPrice } from "@/lib/gaz"
import { cn } from "@/lib/utils"
import type { Alternative } from "@/lib/search-service"

export type ResultatAlternativeCardProps = {
  id: string
  name: string
  district: string | null
  address: string | null
  phone: string | null
  services: Alternative["services"]
  /** Distance à vol d'oiseau depuis la position du client, en km. */
  distanceKm?: number | null
  ratingAverage: number | null
  ratingCount: number
  badge: "none" | "evalue" | "recommande" | "excellent"
  className?: string
}

function getRatingLabel(average: number): string {
  if (average >= 4.5) return "Excellent"
  if (average >= 4) return "Satisfait"
  if (average >= 3) return "Moyen"
  if (average >= 2) return "Insatisfait"
  return "Non satisfait"
}

function serviceIcon(type: Alternative["services"][number]["type"]) {
  if (type === "gas_sale") return Package
  return RotateCcw
}

export function ResultatAlternativeCard({
  id,
  name,
  district,
  address,
  phone,
  services,
  distanceKm = null,
  ratingAverage,
  ratingCount,
  className,
}: ResultatAlternativeCardProps) {
  const localisation = [district, address]
    .filter((part) => Boolean(part && part.trim()))
    .join(" — ")

  const handleItineraire = () => {
    const query = [name, address, district]
      .filter(Boolean)
      .join(", ")
      .trim()
    if (!query) return
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
      "_blank",
      "noopener,noreferrer",
    )
  }

  return (
    <Card
      key={id}
      role="button"
      tabIndex={0}
      aria-label={`Solution alternative chez ${name}`}
      className={cn(
        "border border-border rounded-xl bg-card shadow-sm hover:shadow-md transition-all duration-200 group cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          handleItineraire()
        }
      }}
    >
      <CardContent className="flex flex-col gap-2.5 p-4">
        {/* LIGNE 1 — nom du dépôt + badge "solution alternative" */}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm font-semibold text-foreground">
            {name}
          </p>
          <Badge variant="secondary" className="shrink-0 whitespace-nowrap text-xs">
            Solution alternative
          </Badge>
        </div>

        {/* Note du point de vente */}
        {(ratingAverage !== null &&
          ratingAverage !== undefined &&
          (ratingCount ?? 0) > 0) && (
          <div className="flex items-center gap-2 text-sm">
            <Star className="size-3.5 text-green-500" aria-hidden />
            <span className="font-medium text-foreground">
              {ratingAverage / 100}
            </span>
            <span className="text-muted-foreground/80">·</span>
            <span>
              {getRatingLabel(ratingAverage / 100)} (
              {ratingCount ?? 0} avis)
            </span>
          </div>
        )}

        {/* Marque + grammage du service recherché */}
        <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
          <span className="min-w-0 truncate font-medium text-foreground">
            {services[0]?.brand ?? ""}
          </span>
          <span className="shrink-0 text-right text-muted-foreground">
            {services[0]?.format ?? ""}
          </span>
        </div>

        {/* Localisation */}
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            {localisation || "Localisation non renseignée"}
          </span>
          {distanceKm != null && (
            <span className="ml-2 font-medium text-foreground">
              {distanceKm < 1 ? "< 1 km" : `${distanceKm} km`}
            </span>
          )}
        </div>

        <div className="border-t border-border pt-2.5" />

        {/* Services proposés */}
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Solutions disponibles
        </p>
        <div className="space-y-1.5">
          {services.map((service) => {
            const ServiceIcon = serviceIcon(service.type)
            return (
              <div
                key={`${service.type}-${service.brand}-${service.format}`}
                className="flex items-center gap-1.5 text-xs text-foreground"
              >
                <ServiceIcon className="size-3.5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 truncate">
                  {service.label}
                  {service.price != null && service.price > 0 && (
                    <span className="ml-2 text-xs font-semibold text-primary">
                      · {formatPrice(service.price)} FCFA
                    </span>
                  )}
                </span>
              </div>
            )
          })}
        </div>

        <div className="mt-3 flex items-center gap-2">
          {phone && (
            <a
              href={`tel:${phone}`}
              className="text-xs text-primary underline underline-offset-4 hover:text-primary-foreground"
            >
              <Phone className="size-3.5 shrink-0" aria-hidden />
              {phone}
            </a>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleItineraire}
            className="h-9 w-full min-w-0 px-2 text-center text-xs leading-tight"
          >
            Voir l&rsquo;itin&eacute;raire
          </Button>
        </div>

        <p className="mt-2 text-[10px] text-muted-foreground italic">
          Solution de service — pas de disponibilité immédiate de bouteille.
        </p>
      </CardContent>
    </Card>
  )
}
