"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ChevronDown,
  LocateFixed,
  MapPin,
  Search,
} from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formats } from "@/app/_components/donnees-demo"
import { authClient } from "@/lib/auth-client"
import type { AvailabilityStatus } from "@/db/schema"
import { getCachedSearch, setCachedSearch } from "@/lib/cache-service"
import {
  CLOSED_OVERLAY,
  closeOverlay,
  openDetails,
  openReservation,
  setOverlayStep,
  type DisponibiliteOverlayState,
} from "@/lib/disponibilite-overlay"
import DisponibiliteModal from "@/app/_components/disponibilite-modal"
import type { DisponibiliteItem } from "@/lib/disponibilite-view"
import { ResultatRechercheCard } from "@/app/_components/cards"

const selectClass =
  "mt-1.5 h-12 w-full appearance-none rounded-xl border border-border bg-background px-3 pr-9 text-sm text-foreground outline-none transition-colors focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"

export type SearchResult = DisponibiliteItem & {
  id: string
  brands: string[]
  formats: string[]
  status: AvailabilityStatus | null
  quantity: number | null
}

const PENDING_RESERVATION_KEY = "gazpoints-pending-reservation"

type PendingReservation = {
  disponibiliteId: string
  step: "details" | "reservation"
}

/**
 * Bloc de recherche de gaz : formulaire (marque / format / zone),
 * résultats en direct et fenêtre superposée de disponibilité / réservation.
 * Partagé entre la page d'accueil (hero) et le dashboard client.
 */
export function RechercheGaz() {
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const [brand, setBrand] = useState("")
  const [format, setFormat] = useState("")
  const [zone, setZone] = useState("")
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [overlay, setOverlay] = useState<DisponibiliteOverlayState>(CLOSED_OVERLAY)

  const selectedItem = overlay.disponibiliteId
    ? results?.find((point) => point.disponibiliteId === overlay.disponibiliteId) ?? null
    : null

  const handleOpenDetails = useCallback((point: SearchResult) => {
    setOverlay((current) => openDetails(current, point.disponibiliteId))
  }, [])

  const handleOpenReservation = useCallback((point: SearchResult) => {
    setOverlay((current) => openReservation(current, point.disponibiliteId, null))
  }, [])

  const handleRequireAuth = useCallback(() => {
    const pending: PendingReservation = {
      disponibiliteId: overlay.disponibiliteId ?? "",
      step: overlay.step === "reservation" ? "reservation" : "details",
    }
    if (pending.disponibiliteId) {
      try {
        window.sessionStorage.setItem(PENDING_RESERVATION_KEY, JSON.stringify(pending))
      } catch {
        // sessionStorage indisponible : la connexion reste possible sans reprise.
      }
    }
    router.push("/connexion?redirect=/#trouver-du-gaz")
  }, [overlay.disponibiliteId, overlay.step, router])

  // Reprise du parcours après connexion : rouvre la disponibilité visée.
  useEffect(() => {
    if (!session?.user || !results || results.length === 0 || overlay.disponibiliteId) return
    let pending: PendingReservation | null = null
    try {
      const raw = window.sessionStorage.getItem(PENDING_RESERVATION_KEY)
      if (raw) pending = JSON.parse(raw) as PendingReservation
      window.sessionStorage.removeItem(PENDING_RESERVATION_KEY)
    } catch {
      return
    }
    if (!pending?.disponibiliteId) return
    const found = results.find((p) => p.disponibiliteId === pending.disponibiliteId)
    if (!found) return
    setOverlay((current) => {
      const opened = openDetails(current, found.disponibiliteId)
      return pending.step === "reservation"
        ? openReservation(opened, found.disponibiliteId, null)
        : opened
    })
  }, [session?.user, results, overlay.disponibiliteId])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    // La recherche est réservée aux comptes : un visiteur non connecté
    // est redirigé vers le parcours de connexion existant.
    if (!session?.user) {
      router.push("/connexion?redirect=/#trouver-du-gaz")
      return
    }

    const queryKey = [brand, format, zone].filter(Boolean).join("|")
    let hasCache = false

    try {
      const cached = await getCachedSearch(queryKey)
      if (cached && cached.length > 0) {
        setResults(cached as SearchResult[])
        hasCache = true
      }
    } catch {
      // cache indisponible -> aller au backend
    }

    setLoading(true)
    setError(null)
    setOverlay(CLOSED_OVERLAY)
    if (!hasCache) setResults(null)

    try {
      const params = new URLSearchParams()
      if (brand) params.set("brand", brand)
      if (format) params.set("format", format)
      if (zone) params.set("zone", zone)

      const res = await fetch(`/api/recherche?${params.toString()}`)
      if (res.status === 401) {
        router.push("/connexion?redirect=/#trouver-du-gaz")
        return
      }
      if (!res.ok) throw new Error("Recherche impossible")
      const data = await res.json()
      const results: SearchResult[] = data.results ?? []

      // Une réponse valide contenant zéro résultat est une recherche réussie,
      // et non une erreur : on l'affiche comme telle (pas de message d'erreur).
      setResults(results)
      await setCachedSearch(queryKey, results)
    } catch {
      setError("Une erreur est survenue lors de la recherche.")
    } finally {
      setLoading(false)
    }
  }

  const currentUserId = session?.user?.id ?? null
  const currentUserRole = (session?.user as { role?: string | null } | undefined)?.role ?? null

  return (
    <>
      <Card className="p-5 shadow-sm shadow-primary/5 ring-1 ring-border sm:p-7">
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="font-heading text-xl md:text-2xl lg:text-3xl font-extrabold tracking-tight text-foreground leading-snug">
            Quelle bouteille tu cherches&nbsp;?
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="relative min-w-0">
              <label
                htmlFor="recherche-marque"
                className="text-xs font-medium text-muted-foreground"
              >
                Marque
              </label>
              <Input
                id="recherche-marque"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Exemple : Total, Bocom, Tradex"
                className={selectClass}
              />
            </div>

            <div className="relative min-w-0">
              <label
                htmlFor="recherche-format"
                className="text-xs font-medium text-muted-foreground"
              >
                Format
              </label>
              <select
                id="recherche-format"
                value={format}
                onChange={(event) => setFormat(event.target.value)}
                className={selectClass}
              >
                <option value="">Tous les formats</option>
                {formats.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-muted-foreground" />
            </div>
          </div>

          <div>
            <label
              htmlFor="recherche-zone"
              className="text-xs font-medium text-muted-foreground"
            >
              Zone ou localisation
            </label>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center flex-wrap">
              <input
                id="recherche-zone"
                type="text"
                value={zone}
                onChange={(event) => {
                  setZone(event.target.value)
                  setLocationLabel(null)
                }}
                placeholder="Quartier, rue ou point de repère (ex: Akwa, Bonanjo)"
                className="h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              <Button
                type="button"
                variant="outline"
                className="h-12 shrink-0 gap-2 cursor-pointer"
                onClick={() => {
                  setZone("Douala")
                  setLocationLabel("Ma position actuelle")
                }}
              >
                <LocateFixed className="size-4" />
                Utiliser ma position
              </Button>
            </div>
            {locationLabel && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="size-3.5 text-primary" />
                Position détectée&nbsp;: {locationLabel}
              </p>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            className="h-12 w-full gap-2 text-base cursor-pointer"
            disabled={loading}
          >
            <Search className="size-4" />
            {loading ? "Recherche..." : "Trouver du gaz"}
          </Button>
        </form>
      </Card>

      {error && (
        <p className="mt-4 text-center text-sm text-destructive">{error}</p>
      )}

      {results !== null && results.length > 0 && (
        <div className="mt-8">
          <h3 className="text-center font-heading text-base sm:text-lg font-semibold text-foreground">
            {results.length} point{results.length > 1 ? "s" : ""} trouvé{results.length > 1 ? "s" : ""}
          </h3>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((point) => {
              const isOwnPoint =
                currentUserRole === "vendor" &&
                currentUserId !== null &&
                point.vendorId === currentUserId
              return (
                <ResultatRechercheCard
                  key={point.disponibiliteId || point.id}
                  id={point.id}
                  name={point.name}
                  district={point.district}
                  address={point.address}
                  phone={point.phone}
                  brand={point.brand}
                  format={point.format}
                  status={point.status}
                  disponibiliteId={point.disponibiliteId}
                  isOwnPoint={isOwnPoint}
                  onVoirDisponibilite={() => handleOpenDetails(point)}
                  onReserver={() => handleOpenReservation(point)}
                />
              )
            })}
          </div>
        </div>
      )}

      {results !== null && results.length === 0 && (
        <div className="mt-8 text-center py-8">
          <p className="text-sm text-muted-foreground">
            Aucune information trouvée. Essayez de modifier vos critères de recherche.
          </p>
        </div>
      )}

      {selectedItem && (
        <DisponibiliteModal
          key={selectedItem.disponibiliteId}
          item={selectedItem}
          step={overlay.step}
          onStepChange={(step) => setOverlay((current) => setOverlayStep(current, step))}
          onClose={() => setOverlay(closeOverlay())}
          onRequireAuth={handleRequireAuth}
        />
      )}
    </>
  )
}
