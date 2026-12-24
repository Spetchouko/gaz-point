"use client"

import { useState } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { Star, Quote, MapPin } from "lucide-react"
import {
  avisFirstName,
  avisTypeLabel,
  type AvisPublic,
} from "@/lib/avis-shared"

function AvatarMark({
  name,
  avatarUrl,
  className,
}: {
  name: string
  avatarUrl?: string | null
  className?: string
}) {
  if (avatarUrl) {
    return (
      <Avatar className={cn("size-10 shrink-0", className)}>
        <AvatarImage src={avatarUrl} alt="" />
        <AvatarFallback className="bg-mint text-base font-semibold text-primary-strong">
          {avisFirstName(name).charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
    )
  }

  return (
    <Avatar className={cn("size-10 shrink-0", className)}>
      <AvatarFallback className="bg-mint text-lg font-semibold text-primary-strong">
        {avisFirstName(name).charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  )
}

function RatingStars({ rating }: { rating: number | null }) {
  if (!rating) return null
  return (
    <div className="flex items-center gap-0.5" aria-label={`Note : ${rating} sur 5`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          className={cn(
            "size-3",
            index < rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"
          )}
        />
      ))}
      <span className="text-xs font-semibold text-foreground">{rating}/5</span>
    </div>
  )
}

export function TemoignageCard({ item }: { item: AvisPublic }) {
  return (
    <Card className="h-auto border-border bg-card shadow-sm p-2">
      <CardHeader className="flex items-center gap-2 pb-2">
        <AvatarMark name={item.name} avatarUrl={item.avatarUrl} className="size-8" />
        <div>
          <p className="truncate font-medium text-sm text-foreground">
            {avisFirstName(item.name)}
          </p>
          {item.city && (
            <p className="text-xs text-muted-foreground">
              <MapPin className="size-2.5" /> {item.city}
            </p>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-1.5 p-0">
        <RatingStars rating={item.rating} />
        <Quote className="size-3 text-primary/40" aria-hidden />
        <p className="text-xs leading-relaxed text-muted-foreground">
          {item.quote}
        </p>
      </CardContent>

      <CardFooter className="text-xs border-t border-border pt-2">
        <Badge variant="secondary" className="font-medium">
          {avisTypeLabel(item.type)}
        </Badge>
      </CardFooter>
    </Card>
  )
}

// ✅ Grid de témoignages compacts - reprise alignement cartes abonnement
export function Temoignages({ avis }: { avis: AvisPublic[] }) {
  const [items, setItems] = useState(avis)

  // ✅ Aucun avis : section cachée
  if (items.length === 0) return null

  return (
    <section
      className="w-full bg-sand py-8 md:py-12"
      aria-label="Section témoignages clients"
    >
      <div className="container mx-auto max-w-5xl px-2">
        <div className="mx-auto max-w-md text-center">
          <Badge
            variant="secondary"
            className="h-5 px-2.5 text-xs font-semibold uppercase tracking-[0.15em]"
          >
            Ils nous font confiance
          </Badge>

          <h2 className="mt-4 text-balance font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl md:text-4xl">
            Ce que nos utilisateurs pensent de GazPoints
          </h2>

          <p className="mt-2 text-pretty text-base text-muted-foreground sm:text-lg">
            Des clients et des vendeurs racontent ce que GazPoints change pour
            eux.
          </p>
        </div>

        {/* Positionnement : presque centré avec espace gauche (principe abonnements) */}
        {/* grid max-w-5xl crée un largeur maximale + mx-auto partiellement centré */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 my-6">
          {items.map((item) => (
            <TemoignageCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  )
}