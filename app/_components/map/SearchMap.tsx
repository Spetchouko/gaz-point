"use client"

import { useEffect, useRef, useCallback, useMemo } from "react"
import { useLeaflet } from "@/lib/use-leaflet"
import type { SearchResultItem } from "@/lib/search-service"
import type { Alternative } from "@/lib/search-service"
import { cn } from "@/lib/utils"
import { SearchAnimation } from "./SearchAnimation"
import { SearchAnimationStyles } from "./SearchAnimation"

const ICON_SIZE = [28, 28]
const ICON_ANCHOR = [14, 28]

/**
 * Carte géographique légère avec :
 * - Marqueur bleu pour la position du client + cercle de précision.
 * - Marqueurs verts pour les disponibilités confirmées (le plus proche en évidence).
 * - Marqueurs ambre pour les services de remplacement.
 * - Ligne pointillée uniquement vers le point sélectionné.
 * - Animation de recherche CSS par-dessus.
 *
 * Dépendance : Leaflet chargé via CDN (OpenStreetMap, gratuit, pas de clé API).
 */
export function SearchMap({
  userLocation,
  points,
  alternatives,
  selectedId,
  onPointSelect,
  isSearching,
  className,
}: {
  userLocation: { lat: number; lng: number } | null
  points: SearchResultItem[]
  alternatives: Alternative[]
  selectedId: string | null
  onPointSelect: (point: SearchResultItem | Alternative) => void
  isSearching: boolean
  className?: string
}) {
  const { L, loading, error } = useLeaflet()
  const mapRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const markersRef = useRef<any[]>([])
  const linesRef = useRef<any[]>([])
  const circleRef = useRef<any>(null)
  const clientMarkerRef = useRef<any>(null)

  // Point le plus proche (disponibilité confirmée) quand position connue
  const closestPoint = useMemo(() => {
    if (!userLocation || points.length === 0) return null
    let closest: SearchResultItem | null = null
    let closestDist = Infinity
    for (const p of points) {
      if (p.latitude != null && p.longitude != null && p.distanceKm != null) {
        if (p.distanceKm < closestDist) {
          closestDist = p.distanceKm
          closest = p
        }
      }
    }
    return closest
  }, [userLocation, points])

  // Point sélectionné
  const selectedPoint = useMemo(() => {
    if (!selectedId) return null
    return (
      points.find(
        (p) => p.id === selectedId || p.disponibiliteId === selectedId,
      ) ??
      alternatives.find((a) => a.id === selectedId) ??
      null
    )
  }, [selectedId, points, alternatives])

  // Initialisation de la carte quand Leaflet est prêt
  useEffect(() => {
    if (!L || !containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: false,
      tap: true,
      touchZoom: true,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
    }).setView(
      [userLocation?.lat ?? 4.05, userLocation?.lng ?? 9.67],
      13,
    )

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors",
    }).addTo(map)

    mapRef.current = map

    return () => {
      markersRef.current.forEach((m: any) => map.removeLayer(m))
      markersRef.current = []
      linesRef.current.forEach((l: any) => map.removeLayer(l))
      linesRef.current = []
      if (circleRef.current) {
        map.removeLayer(circleRef.current)
        circleRef.current = null
      }
      if (clientMarkerRef.current) {
        map.removeLayer(clientMarkerRef.current)
        clientMarkerRef.current = null
      }
      map.remove()
      mapRef.current = null
    }
  }, [L, userLocation?.lat, userLocation?.lng])

  // Recentrer une seule fois sur la position client au premier chargement
  useEffect(() => {
    const map = mapRef.current
    if (!map || !userLocation) return
    map.setView([userLocation.lat, userLocation.lng], 13)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Marqueur client + cercle de précision
  useEffect(() => {
    const map = mapRef.current
    if (!map || !L || !userLocation) return

    // Supprimer l'ancien marqueur client et cercle
    if (clientMarkerRef.current) {
      map.removeLayer(clientMarkerRef.current)
      clientMarkerRef.current = null
    }
    if (circleRef.current) {
      map.removeLayer(circleRef.current)
      circleRef.current = null
    }

    // Cercle discret autour de la position (rayon 100 m indicatif)
    const circle = L.circle([userLocation.lat, userLocation.lng], {
      radius: 100,
      color: "#16a34a",
      fillColor: "#16a34a",
      fillOpacity: 0.12,
      weight: 1.5,
      opacity: 0.6,
    }).addTo(map)
    circleRef.current = circle

    // Marqueur client (bleu, distinct des marqueurs points de vente)
    const clientIcon = L.divIcon({
      className: "gp-map-client-icon",
      html: `
        <div class="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center border-2 border-white shadow-sm ring-2 ring-primary/50">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L15 6l5 0 0 5-5 5-5-5 0-5-5 0z"/></svg>
        </div>
      `,
      iconSize: ICON_SIZE,
      iconAnchor: ICON_ANCHOR,
    })
    const clientMarker = L.marker([userLocation.lat, userLocation.lng], {
      icon: clientIcon,
      zIndexOffset: 2000,
    }).addTo(map)
    clientMarkerRef.current = clientMarker
  }, [L, userLocation?.lat, userLocation?.lng])

  // Rendre les marqueurs et lignes (ligne pointillée uniquement vers le sélectionné)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !L) return

    // Supprimer les anciennes couches de points
    markersRef.current.forEach((m: any) => map.removeLayer(m))
    markersRef.current = []
    linesRef.current.forEach((l: any) => map.removeLayer(l))
    linesRef.current = []

    const allPoints: Array<{
      lat: number
      lng: number
      id: string
      name: string
      type: "dispo" | "alternative"
      isClosest: boolean
      distanceKm: number | null
    }> = []

    for (const p of points) {
      if (p.latitude != null && p.longitude != null) {
        allPoints.push({
          lat: p.latitude,
          lng: p.longitude,
          id: p.disponibiliteId || p.id,
          name: p.name,
          type: "dispo",
          isClosest:
            (closestPoint &&
              (closestPoint.id === p.id ||
                closestPoint.disponibiliteId === p.disponibiliteId)) ||
            false,
          distanceKm: p.distanceKm,
        })
      }
    }

    for (const a of alternatives) {
      if (a.latitude != null && a.longitude != null) {
        allPoints.push({
          lat: a.latitude,
          lng: a.longitude,
          id: a.id,
          name: a.name,
          type: "alternative",
          isClosest: false,
          distanceKm: a.distanceKm,
        })
      }
    }

    // Si pas de position client mais des points, afficher tous les points
    if (!userLocation && allPoints.length > 0) {
      const bounds = L.latLngBounds(allPoints.map((p) => [p.lat, p.lng]))
      map.fitBounds(bounds.pad(0.15))
    }

    for (const p of allPoints) {
      const isSelected =
        (selectedPoint &&
          ((selectedPoint as any).type === "dispo" &&
            ((selectedPoint as any).id === p.id ||
              (selectedPoint as any).disponibiliteId === p.id)) ||
          ((selectedPoint as any).type === "alternative" &&
            (selectedPoint as any).id === p.id)) ||
        false

      const iconDiv =
        p.type === "alternative"
          ? `
            <div class="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center border border-white shadow-sm ring-1 ring-amber-400/30">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8l3 3 5-5"/></svg>
            </div>
          `
          : p.isClosest
            ? `
            <div class="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center border-2 border-white shadow-md ring-2 ring-emerald-600/30">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8l3 3 5-5"/></svg>
            </div>
          `
            : `
            <div class="w-5 h-5 rounded-full bg-slate-500 text-white flex items-center justify-center border border-white shadow-sm ring-1 ring-slate-400/30">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/></svg>
            </div>
          `

      const icon = L.divIcon({
        className: "gp-map-marker",
        html: iconDiv,
        iconSize: p.type === "alternative" ? [20, 20] : ICON_SIZE,
        iconAnchor: p.type === "alternative" ? [10, 20] : ICON_ANCHOR,
      })

      const marker = L.marker([p.lat, p.lng], {
        icon,
        zIndexOffset: p.isClosest ? 1000 : 0,
      })
        .bindTooltip(
          `<strong>${p.name}</strong>${
            p.distanceKm != null
              ? `<br/>${
                  p.distanceKm < 1 ? "< 1 km" : p.distanceKm + " km"
                }`
              : ""
          }`,
          { direction: "top", offset: [0, -18], opacity: 0.95 },
        )
        .on("click", () => {
          const point =
            points.find(
              (x) => x.disponibiliteId === p.id || x.id === p.id,
            ) ??
            alternatives.find((x) => x.id === p.id) ??
            null
          if (point) onPointSelect(point)
          map.flyTo([p.lat, p.lng], map.getZoom(), { duration: 1 })
        })
        .addTo(map)

      markersRef.current.push(marker)

      // Ligne pointillée du client vers le point sélectionné uniquement
      if (userLocation && isSelected) {
        const line = L.polyline(
          [[userLocation.lat, userLocation.lng], [p.lat, p.lng]],
          {
            color: p.isClosest ? "#16a34a" : "#94a3b8",
            weight: 2.5,
            opacity: 0.6,
            dashArray: "6, 8",
          },
        ).addTo(map)
        linesRef.current.push(line)
      }
    }

    // Recentrer sur le point sélectionné s'il a des coordonnées
    if (
      selectedPoint &&
      selectedPoint.latitude != null &&
      selectedPoint.longitude != null &&
      mapRef.current
    ) {
      const map2 = mapRef.current
      map2.flyTo([selectedPoint.latitude, selectedPoint.longitude], map2.getZoom(), {
        duration: 1,
        animate: true,
      })
    }
  }, [L, points, alternatives, selectedPoint, closestPoint, userLocation, onPointSelect])

  if (error) {
    return (
      <div
        className={cn(
          "w-full h-full rounded-2xl border border-border bg-muted flex items-center justify-center",
          className,
        )}
      >
        <p className="text-sm text-muted-foreground">
          Carte indisponible ({error}). Les résultats restent affichés ci-dessous.
        </p>
      </div>
    )
  }

  if (!L || loading) {
    return (
      <div
        className={cn(
          "w-full h-full rounded-2xl border border-border bg-muted flex items-center justify-center",
          className,
        )}
      >
        <p className="text-sm text-muted-foreground">Chargement de la carte…</p>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative w-full h-full rounded-2xl border border-border overflow-hidden shadow-sm bg-muted",
        className,
      )}
    >
      <SearchAnimationStyles />
      {isSearching && userLocation && (
        <div
          className="absolute inset-0 z-30 bg-white/80 backdrop-blur-sm flex items-center justify-center pointer-events-none"
        >
          <SearchAnimation active lat={userLocation.lat} lng={userLocation.lng} />
        </div>
      )}
      {isSearching ? (
        <div className="absolute inset-0 z-10 opacity-40" />
      ) : null}
    </div>
  )
}
