"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { normalizeCoordinate } from "@/lib/search-service"

export type GeolocationState =
  | "idle"
  | "requesting"
  | "granted"
  | "denied"
  | "unavailable"

export type GeolocationResult = {
  lat: number
  lng: number
  accuracy: number | null
  /** Horodatage de récupération (epoch ms). */
  timestamp: number
}

/**
 * Hook de géolocalisation ponctuelle (getCurrentPosition, pas de watch).
 *
 * - Mémorise la dernière position valide pendant la session (état React local).
 * - Ne redemande pas la position si elle est déjà disponible et récente
 *   (fraîcheur configurable, défaut 5 minutes).
 * - Ne fait pas de suivi permanent (pas de watchPosition).
 * - Gère : refus, indisponibilité, timeout, imprécision, erreur réseau.
 * - Ne stocke jamais durablement les coordonnées personnelles.
 */
export function useGeolocation({
  freshnessMs = 5 * 60 * 1000,
}: { freshnessMs?: number } = {}) {
  const [state, setState] = useState<GeolocationState>("idle")
  const [location, setLocation] = useState<GeolocationResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const controllerRef = useRef<AbortController | null>(null)

  const isFresh = useCallback(
    (result: GeolocationResult) => {
      return Date.now() - result.timestamp <= freshnessMs
    },
    [freshnessMs],
  )

  const request = useCallback(
    (options: PositionOptions = {}): Promise<GeolocationResult | null> => {
      return new Promise((resolve) => {
        if (!navigator.geolocation) {
          setState("unavailable")
          setError("Géolocalisation indisponible sur cet appareil.")
          resolve(null)
          return
        }

        // Réutiliser la position récente si disponible
        if (location && isFresh(location)) {
          setState("granted")
          resolve(location)
          return
        }

        // Annuler toute requête en cours
        if (controllerRef.current) {
          controllerRef.current.abort()
        }
        const controller = new AbortController()
        controllerRef.current = controller

        setState("requesting")
        setError(null)

        const defaultOptions: PositionOptions = {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
          ...options,
        }

        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (controller.signal.aborted) return
            const { latitude, longitude, accuracy } = position.coords
            const lat = normalizeCoordinate(latitude, 90)
            const lng = normalizeCoordinate(longitude, 180)
            if (lat == null || lng == null) {
              setState("unavailable")
              setError("Position GPS invalide.")
              resolve(null)
              return
            }
            const result: GeolocationResult = {
              lat,
              lng,
              accuracy: accuracy ?? null,
              timestamp: Date.now(),
            }
            setState("granted")
            setLocation(result)
            resolve(result)
          },
          (err) => {
            if (controller.signal.aborted) return
            let message = "Impossible de déterminer votre position."
            let nextState: GeolocationState = "unavailable"
            switch (err.code) {
              case err.PERMISSION_DENIED:
                message =
                  "Géolocalisation refusée. Vous pouvez toujours rechercher par quartier ou point de repère."
                nextState = "denied"
                break
              case err.POSITION_UNAVAILABLE:
                message = "Position indisponible."
                break
              case err.TIMEOUT:
                message = "Délai de géolocalisation dépassé."
                break
            }
            setState(nextState)
            setError(message)
            resolve(null)
          },
          defaultOptions,
        )
      })
    },
    [location, isFresh],
  )

  const reset = useCallback(() => {
    setState("idle")
    setLocation(null)
    setError(null)
  }, [])

  return { state, location, error, request, reset, isFresh }
}
