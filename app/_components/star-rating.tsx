"use client"

import { useState, useCallback } from "react"
import { Star } from "lucide-react"
import { cn } from "@/lib/utils"

interface StarRatingProps {
  /** Note actuelle (1-5) */
  value?: number
  /** Nombre max d'étoiles */
  max?: number
  /** Taille des étoiles */
  size?: "sm" | "md" | "lg"
  /** Si l'utilisateur peut interagir */
  interactive?: boolean
  /** Callback quand la note change */
  onChange?: (rating: number) => void
  /** Texte pour l'accessibilité */
  ariaLabel?: string
  /** Afficher la valeur numérique à côté */
  showValue?: boolean
  /** Classe CSS personnalisée */
  className?: string
}

const SIZE_CLASSES = {
  sm: "h-6 w-6",
  md: "h-8 w-8",
  lg: "h-10 w-10",
}

const GAP_CLASSES = {
  sm: "gap-0.5",
  md: "gap-1",
  lg: "gap-1.5",
}

export function StarRating({
  value = 0,
  max = 5,
  size = "md",
  interactive = false,
  onChange,
  ariaLabel = "Notation",
  showValue = false,
  className,
}: StarRatingProps) {
  const [hoverValue, setHoverValue] = useState(0)
  const [isHovering, setIsHovering] = useState(false)

  const displayValue = isHovering ? hoverValue : value

  const handleClick = useCallback(
    (rating: number) => {
      if (!interactive) return
      onChange?.(rating)
    },
    [interactive, onChange]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent, rating: number) => {
      if (!interactive) return
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        onChange?.(rating)
      } else if (e.key === "ArrowRight" && rating < max) {
        e.preventDefault()
        onChange?.(rating + 1)
      } else if (e.key === "ArrowLeft" && rating > 1) {
        e.preventDefault()
        onChange?.(rating - 1)
      }
    },
    [interactive, max, onChange]
  )

  return (
    <div
      className={cn(
        "inline-flex items-center",
        GAP_CLASSES[size],
        className
      )}
      role={interactive ? "radiogroup" : "img"}
      aria-label={ariaLabel}
      aria-readonly={!interactive}
      onMouseLeave={() => {
        setIsHovering(false)
        setHoverValue(0)
      }}
    >
      {Array.from({ length: max }, (_, i) => i + 1).map((star) => (
        <button
          key={star}
          type={interactive ? "button" : undefined}
          role={interactive ? "radio" : undefined}
          aria-checked={displayValue >= star}
          aria-label={`${star} étoile${star > 1 ? "s" : ""}`}
          tabIndex={interactive ? 0 : -1}
          onClick={() => handleClick(star)}
          onKeyDown={(e) => handleKeyDown(e, star)}
          onMouseEnter={() => {
            if (interactive) {
              setIsHovering(true)
              setHoverValue(star)
            }
          }}
          className={cn(
            "flex items-center justify-center p-0.5 transition-transform hover:scale-110",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded",
            interactive ? "cursor-pointer" : "cursor-default",
            displayValue >= star ? "text-yellow-400" : "text-muted-foreground/30"
          )}
          style={{ fontSize: SIZE_CLASSES[size].replace("h-", "").replace("w-", "") + "px" }}
          disabled={!interactive}
        >
          <Star
            className={cn(
              "fill-current",
              displayValue >= star ? "fill-yellow-400" : ""
            )}
            size={parseInt(SIZE_CLASSES[size].replace("h-", "").replace("w-", ""))}
            strokeWidth={1.5}
          />
        </button>
      ))}
      {showValue && value > 0 && (
        <span className="ml-2 text-sm font-medium text-foreground">
          {typeof value === "number" && value % 1 !== 0 ? value.toFixed(1) : value}
          <span className="text-muted-foreground">/5</span>
        </span>
      )}
    </div>
  )
}

/** Composant pour afficher une note moyenne (non interactif) */
export function AverageRating({
  average,
  count,
  size = "md",
  showCount = true,
  className,
}: {
  average: number | null
  count: number
  size?: "sm" | "md" | "lg"
  showCount?: boolean
  className?: string
}) {
  if (average === null || average === undefined || count === 0) {
    return (
      <div className={cn("inline-flex items-center gap-1", className)}>
        <span className="text-muted-foreground text-sm">Pas encore évalué</span>
      </div>
    )
  }

  return (
    <div className={cn("inline-flex items-center gap-1", className)}>
      <StarRating value={average} size={size} interactive={false} max={5} />
      {showCount && (
        <span className="text-sm text-muted-foreground">
          {average.toFixed(1)}/5 <span className="text-xs">({count})</span>
        </span>
      )}
    </div>
  )
}

/** Badge de réputation selon le niveau */
export function RatingBadge({
  badge,
  size = "md",
  className,
  onClick,
}: {
  badge: "none" | "evalue" | "recommande" | "excellent"
  size?: "sm" | "md" | "lg"
  className?: string
  onClick?: () => void
}) {
  if (badge === "none") return null

  const configs = {
    evalue: {
      label: "Évalué",
      className: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
      icon: "📝",
    },
    recommande: {
      label: "Recommandé",
      className: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-gray-300",
      icon: "✅",
    },
    excellent: {
      label: "Excellent service",
      className: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
      icon: "⭐",
    },
  }

  const config = configs[badge]
  if (!config) return null

  const sizeClasses = {
    sm: "px-2 py-0.5 text-xs",
    md: "px-2.5 py-1 text-sm",
    lg: "px-3 py-1.5 text-base",
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-medium",
        config.className,
        sizeClasses[size],
        className
      )}
      onClick={onClick}
    >
      <span aria-hidden>{config.icon}</span>
      {config.label}
    </span>
  )
}

/** Affichage de la note client pour le dashboard vendeur (étoiles + note + nb avis sur ligne 1, label sur ligne 2) */
export function VendorRatingDisplay({
  average,
  count,
  className,
}: {
  average: number | null
  count: number
  className?: string
}) {
  if (average === null || average === undefined || count === 0) {
    return (
      <span className={cn("text-muted-foreground text-sm", className)}>
        Aucun avis
      </span>
    )
  }

  const avg = average / 100
  let label: string
  let color: string
  if (avg >= 4.5) {
    label = "Excellent"
    color = "text-green-600"
  } else if (avg >= 4) {
    label = "Satisfait"
    color = "text-green-500"
  } else if (avg >= 3) {
    label = "Moyen"
    color = "text-yellow-500"
  } else if (avg >= 2) {
    label = "Insatisfait"
    color = "text-orange-500"
  } else {
    label = "Tr\u00E8s insatisfait"
    color = "text-red-500"
  }

  const roundedAvg = Math.round(avg)
  const avisLabel = count === 1 ? "avis" : "avis"

  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      {/* Ligne 1 : Étoiles + note numérique + nombre d'avis */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <StarRating value={roundedAvg} size="sm" interactive={false} max={5} />
        <span className={cn("font-medium text-sm", color)}>
          {avg.toFixed(1)}/5 ({count} {avisLabel})
        </span>
      </div>
      {/* Ligne 2 : Appréciation qualitative seule */}
      <span className={cn("text-sm font-medium", color)}>
        {label}
      </span>
    </div>
  )
}