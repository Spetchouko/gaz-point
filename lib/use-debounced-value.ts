"use client"

import { useEffect, useState } from "react"

/**
 * Retarde la propagation d'une valeur rapidly-changeante (typiquement un
 * champ de recherche) afin d'éviter un appel réseau par frappe clavier.
 * La valeur affichée dans le champ reste immédiate, seule la valeur utilisée
 * pour les requêtes est différée.
 */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}
