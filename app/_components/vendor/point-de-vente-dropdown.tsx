"use client"

import { useState, useEffect, useRef } from "react"
import { MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useDashboardSession } from "@/lib/auth-session"

interface PointDeVenteDropdownProps {
  selectedId: string
  onSelect: (id: string) => void
  disabled?: boolean
  placeholder?: string
}

interface PointOption {
  id: string
  name: string
  district: string
}

function formatPointLabel(point: PointOption | undefined, fallback: string) {
  if (!point) return fallback
  return `${point.name} — ${point.district}`
}

export function PointDeVenteDropdown({
  selectedId,
  onSelect,
  disabled = false,
  placeholder = "Sélectionner un point de vente",
}: PointDeVenteDropdownProps) {
  const [points, setPoints] = useState<PointOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  // Libellé visible (nom — district) du point sélectionné. Permet d'afficher
  // le nom même si la liste des points n'est pas encore rechargée après une
  // sélection, évitant que l'identifiant technique ne s'affiche par erreur.
  const [selectedLabel, setSelectedLabel] = useState<string>("")
  const containerRef = useRef<HTMLDivElement>(null)
  const { user, isLoading: sessionLoading } = useDashboardSession()

  const selectedPoint = points.find((p) => p.id === selectedId)

  // Le panneau est visible s'il est ouvert explicitement, ou si aucun point
  // valide n'est encore sélectionné (aucun blocage au chargement initial).
  const showPanel = open || (selectedId !== "" && !selectedPoint)

  // Ferme le panneau au clic extérieur (comportement standard d'un select).
  useEffect(() => {
    if (!open) return

    function handleOutsideClick(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener("mousedown", handleOutsideClick)
    return () => document.removeEventListener("mousedown", handleOutsideClick)
  }, [open])

  // Load points de vente for the vendor
  useEffect(() => {
    if (sessionLoading) return
    if (!user) {
      // Session absente : on ne reste pas bloqué sur "Chargement…".
      setLoading(false)
      setError("Connectez-vous pour sélectionner un point de vente.")
      return
    }

    let cancelled = false

    async function loadPoints() {
      try {
        setLoading(true)
        const response = await fetch(`/api/point-de-vente/mine`, {
          headers: { Accept: "application/json" },
        })
        if (!response.ok) {
          throw new Error("Impossible de charger les points de vente")
        }
        const data = await response.json()
        if (cancelled) return
        setPoints(Array.isArray(data.points) ? data.points : [])
        setError(null)
      } catch (err) {
        console.error("[point-de-vente-dropdown] Erreur:", err)
        if (cancelled) return
        setError("Impossible de charger les points de vente. Réessayez.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadPoints()
    return () => {
      cancelled = true
    }
  }, [sessionLoading, user?.id])

  if (loading) {
    return (
      <div className="h-16 flex items-center justify-center text-muted-foreground">
        Chargement…
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
        <p className="text-sm text-destructive">{error}</p>
      </div>
    )
  }

  return (
    <div className="relative" ref={containerRef}>
      {/* Sélecteur : affiche le point sélectionné et ouvre/ferme la liste */}
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={showPanel}
        aria-label={placeholder}
        onClick={() => setOpen((value) => !value)}
        className="w-full border border-border rounded-lg bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50 flex items-center justify-between gap-2 text-left"
      >
        <span
          className="truncate"
          style={{ color: disabled ? "var(--muted-foreground)" : "inherit" }}
        >
          {selectedLabel ||
            (selectedPoint
              ? formatPointLabel(selectedPoint, placeholder)
              : placeholder)}
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
          className="shrink-0 pointer-events-none text-muted-foreground"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {/* Dropdown options panel */}
      {showPanel && (
        <div
          role="listbox"
          aria-label="Points de vente"
          className="absolute left-0 right-0 mt-2 rounded-lg bg-white border border-border shadow-lg z-50 border-t-4 border-primary/60"
          style={{ maxHeight: "200px", overflowY: "auto" }}
        >
          {/* No points message */}
          {points.length === 0 && (
            <div className="p-4 text-center text-muted-foreground">
              <p>Aucun point de vente disponible</p>
              <Button
                size="sm"
                onClick={() => (window.location.href = "/dashboard/depot/points")}
              >
                Créer mon premier point de vente
              </Button>
            </div>
          )}

          {/* Points list */}
          {points.length > 0 && (
            <div className="max-h-80 space-y-1 px-1 py-1">
              {points.map((point) => (
                <Button
                  key={point.id}
                  type="button"
                  size="sm"
                  variant={selectedId === point.id ? "default" : "outline"}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors hover:bg-primary/5 group"
                  onClick={() => {
                    onSelect(point.id)
                    setSelectedLabel(formatPointLabel(point, placeholder))
                    setOpen(false)
                  }}
                >
                  <span className="flex items-center gap-2">
                    <MapPin className="size-3 shrink-0 text-primary" aria-hidden />
                    <span className="font-medium truncate">{point.name}</span>
                  </span>
                  <span className="text-xs text-muted-foreground truncate">
                    {point.district}
                  </span>
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}