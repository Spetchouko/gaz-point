"use client"

import { useEffect, useState, useRef, useCallback } from "react"

declare global {
  interface Window {
    L?: any
  }
}

/**
 * Charge Leaflet depuis un CDN (pas d'installation npm requise).
 * Retourne l'objet L global quand il est prêt, null sinon.
 *
 * Leaflet est utilisé via OpenStreetMap (tuiles gratuites, pas de clé API).
 * Cela respecte la règle : pas de service cartographique payant sans validation.
 */
export function useLeaflet(): {
  L: typeof L | null
  loading: boolean
  error: string | null
} {
  const [L, setL] = useState<any | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loadedRef = useRef(false)

  const load = useCallback(() => {
    if (loadedRef.current || typeof window === "undefined") return
    if (window.L) {
      setL(window.L)
      return
    }
    loadedRef.current = true
    setLoading(true)
    setError(null)

    // Charger le CSS Leaflet
    const cssLink = document.createElement("link")
    cssLink.rel = "stylesheet"
    cssLink.href =
      "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
    document.head.appendChild(cssLink)

    // Charger le script Leaflet
    const script = document.createElement("script")
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
    script.async = true
    script.onload = () => {
      setLoading(false)
      if (window.L) {
        setL(window.L)
      } else {
        setError("Leaflet n'a pas pu être initialisé.")
      }
    }
    script.onerror = () => {
      setLoading(false)
      setError("Impossible de charger la bibliothèque cartographique.")
    }
    document.head.appendChild(script)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { L, loading, error }
}
