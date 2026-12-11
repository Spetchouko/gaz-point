"use client"

import { useCallback, useEffect, useState } from "react"
import {
  INITIAL_SERVICE_BRANDS,
  INITIAL_SERVICE_FORMATS,
  mergeServiceCatalogValues,
  type ServiceCatalogKind,
} from "@/lib/vendor-service-catalog"

export type ServiceCatalogState = {
  /** Marques officielles + marques enregistrées durablement en base. */
  brands: string[]
  /** Grammages initiaux + grammages enregistrés durablement en base. */
  formats: string[]
  loading: boolean
  error: string | null
  /** Ajoute (ou retrouve) une marque/grammage dans le catalogue durable. */
  addCatalogValue: (kind: ServiceCatalogKind, value: string) => Promise<{ value: string; duplicate: boolean }>
}

type CatalogResponse = {
  brands?: string[]
  formats?: string[]
  value?: string
  duplicate?: boolean
  error?: string
}

async function fetchCatalog(): Promise<CatalogResponse> {
  const response = await fetch("/api/depot/catalog", {
    headers: { Accept: "application/json" },
  })
  const payload = (await response.json().catch(() => null)) as CatalogResponse | null
  if (!response.ok) {
    throw new Error(payload?.error || "Impossible de charger le catalogue des marques et grammages")
  }
  return payload ?? {}
}

/**
 * Catalogue des marques et grammages pour « Mes services ».
 * Les valeurs officielles sont disponibles immédiatement (aucun flash vide) ;
 * elles sont ensuite fusionnées avec celles lues en base. Si la lecture
 * échoue, les valeurs initiales restent utilisables hors ligne.
 */
export function useServiceCatalog(): ServiceCatalogState {
  const [brands, setBrands] = useState<string[]>(() => [...INITIAL_SERVICE_BRANDS])
  const [formats, setFormats] = useState<string[]>(() => [...INITIAL_SERVICE_FORMATS])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const catalog = await fetchCatalog()
        if (cancelled) return
        setBrands(mergeServiceCatalogValues(INITIAL_SERVICE_BRANDS, catalog.brands))
        setFormats(mergeServiceCatalogValues(INITIAL_SERVICE_FORMATS, catalog.formats))
        setError(null)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : "Catalogue indisponible")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const addCatalogValue = useCallback(
    async (kind: ServiceCatalogKind, value: string): Promise<{ value: string; duplicate: boolean }> => {
      const response = await fetch("/api/depot/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ kind, value }),
      })
      const payload = (await response.json().catch(() => null)) as CatalogResponse | null
      if (!response.ok || !payload?.value) {
        throw new Error(payload?.error || "Impossible d'enregistrer cette valeur dans le catalogue")
      }
      if (payload.brands) {
        setBrands(mergeServiceCatalogValues(INITIAL_SERVICE_BRANDS, payload.brands))
      }
      if (payload.formats) {
        setFormats(mergeServiceCatalogValues(INITIAL_SERVICE_FORMATS, payload.formats))
      }
      return { value: payload.value, duplicate: payload.duplicate === true }
    },
    [],
  )

  return { brands, formats, loading, error, addCatalogValue }
}
