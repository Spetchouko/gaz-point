"use client"

import { cn } from "@/lib/utils"
import { Tag } from "lucide-react"

interface PubliciteBadgeProps {
  className?: string
}

/**
 * Badge "ESPACE PUB" affiché au-dessus des zones publicitaires.
 * Design moderne aux couleurs GazPoints (vert/blanc).
 * Apparaît uniquement quand une publicité valide est diffusée.
 */
export function PubliciteBadge({ className }: PubliciteBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary border border-primary/20 shadow-sm",
        "transition-all duration-200 hover:bg-primary/15 hover:border-primary/30",
        "motion-reduce:transition-none",
        className
      )}
      aria-label="Espace publicitaire"
    >
      <Tag className="size-3 shrink-0" aria-hidden="true" />
      <span>ESPACE PUB</span>
    </span>
  )
}

/**
 * Wrapper qui affiche le badge + la publicité ensemble.
 * Le badge n'apparaît que si l'enfant (la pub) est rendu.
 */
export function PubliciteWithBadge({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between">
        <PubliciteBadge />
      </div>
      <div>{children}</div>
    </div>
  )
}