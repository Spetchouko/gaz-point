"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  LogIn,
  MapPin,
  RefreshCw,
  Search,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { GasBrandAutocomplete } from "@/app/_components/gas-brand-autocomplete"
import { Input } from "@/components/ui/input"
import { ResultatRechercheCard } from "@/app/_components/cards/resultat-recherche-card"
import { ResultatAlternativeCard } from "@/app/_components/cards/resultat-alternative-card"
import DisponibiliteModal from "@/app/_components/disponibilite-modal"
import { bottleFormats } from "@/lib/gaz"
import { useSafeSession } from "@/lib/auth-session"
import { trackEvent } from "@/lib/analytics"
import {
  normalizeCoordinate,
  SearchError,
  searchService,
  type Alternative,
  type SearchCriteria,
  type SearchResultItem,
  type SearchResponse,
} from "@/lib/search-service"
import { useGeolocation } from "@/lib/use-geolocation"
import { cn } from "@/lib/utils"
import {
  CLOSED_OVERLAY,
  closeOverlay,
  openDetails,
  openReservation,
  setOverlayStep,
  setReservationQuantity,
  type DisponibiliteOverlayState,
} from "@/lib/disponibilite-overlay"

type ViewState =
  | "loading"
  | "results"
  | "alternatives"
  | "empty"
  | "error"
  | "auth"
  | "unauthorized"

type ResultatsRechercheState = {
  view: ViewState
  errorMessage?: string
}

type RequestError = { code: string; status?: number; message: string }

/**
 * Formulaire de recherche utilisé directement sur la page de résultats.
 */
function SearchForm({
  initialBrand,
  initialFormat,
  initialZone,
  isSubmitting,
  onSearch,
}: {
  initialBrand: string
  initialFormat: string
  initialZone: string
  isSubmitting: boolean
  onSearch: (criteria: SearchCriteria) => void
}) {
  const [brand, setBrand] = useState(initialBrand)
  const [format, setFormat] = useState(initialFormat)
  const [zone, setZone] = useState(initialZone)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [geoState, setGeoState] = useState<
    "idle" | "requesting" | "granted" | "denied" | "unavailable"
  >("idle")
  const [coordinates, setCoordinates] = useState<{
    lat: number
    lng: number
  } | null>(null)

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSearch(
      searchService.normalizeCriteria({
        brand: brand || undefined,
        format,
        zone: zone || undefined,
        lat: coordinates?.lat ?? null,
        lng: coordinates?.lng ?? null,
      })
    )
  }

  const handleGeolocate = async () => {
    if (!navigator.geolocation) {
      setGeoState("unavailable")
      return
    }
    setGeoState("requesting")
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        })
      })
      const lat = normalizeCoordinate(position.coords.latitude, 90)
      const lng = normalizeCoordinate(position.coords.longitude, 180)
      if (lat == null || lng == null) {
        setGeoState("unavailable")
        return
      }
      setCoordinates({ lat, lng })
      setGeoState("granted")
      setLocationLabel("Ma position actuelle")
    } catch {
      setGeoState("denied")
    }
  }

  return (
    <Card id="recherche-gaz" className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-heading text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
            Quelle bouteille cherchez-vous&nbsp;?
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setBrand("")
              setFormat("")
              setZone("")
              setLocationLabel(null)
              setCoordinates(null)
              setGeoState("idle")
              onSearch(searchService.normalizeCriteria({ format: "" }))
            }}
            className="h-9 text-xs text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Réinitialiser
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="relative min-w-0">
            <label
              htmlFor="recherche-marque"
              className="text-xs font-medium text-muted-foreground"
            >
              Marque
            </label>
            <GasBrandAutocomplete
              id="recherche-marque"
              value={brand}
              onValueChange={setBrand}
              className="mt-1.5 rounded-xl border border-input bg-background px-3 outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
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
              className="mt-1.5 h-12 w-full appearance-none rounded-xl border border-input bg-background px-3 pr-10 text-sm text-foreground appearance-none pr-10 select-none outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">Tous les formats</option>
              {bottleFormats.map((item) => {
                const badge =
                  item === "12,5 kg"
                    ? " ★ Le plus recherché"
                    : item === "6 kg"
                      ? " ★ Très recherché"
                      : ""
                return (
                  <option key={item} value={item}>
                    {item}{badge}
                  </option>
                )
              })}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-muted-foreground"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="recherche-zone"
            className="text-xs font-medium text-muted-foreground"
          >
            Zone ou localisation
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:flex-wrap">
            <Input
              id="recherche-zone"
              type="text"
              value={zone}
              onChange={(event) => {
                setZone(event.target.value)
                setLocationLabel(null)
                setCoordinates(null)
                setGeoState("idle")
              }}
              placeholder="Quartier, rue ou point de repère (ex: Akwa, Bonanjo)"
              className="h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <Button
              type="button"
              variant="outline"
              className="h-12 shrink-0 gap-2 cursor-pointer"
              disabled={geoState === "requesting"}
              onClick={handleGeolocate}
            >
              {geoState === "requesting" ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Détection…
                </>
              ) : (
                <>
                  <LocateFixed className="size-4" />
                  Utiliser ma position
                </>
              )}
            </Button>
          </div>
          {locationLabel && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="size-3.5 text-primary" aria-hidden />
              Position détectée&nbsp;: {locationLabel}
            </p>
          )}
          {geoState === "denied" && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <AlertCircle className="size-3.5 text-muted-foreground" aria-hidden />
              Géolocalisation refusée — recherche dans tous les dépôts.
            </p>
          )}
        </div>

        <Button
          type="submit"
          className="h-12 w-full rounded-xl border border-input bg-primary px-4 text-base font-medium text-primary-foreground transition-colors hover:bg-primary-strong focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-ring/50 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={isSubmitting}
        >
          <Search className="size-4 mr-2" />
          {isSubmitting ? "Recherche…" : "Trouver du gaz"}
        </Button>
      </form>
    </Card>
  )
}

/**
 * Page de résultats native de l'espace client.
 */
export function ResultatsRecherche() {
  const params = useSearchParams()
  const router = useRouter()
  const brand = params.get("brand")?.trim() ?? ""
  const format = params.get("format")?.trim() ?? ""
  const zone = params.get("zone")?.trim() ?? ""
  const latParam = params.get("lat")
  const lngParam = params.get("lng")
  const pageParam = params.get("page")
  const pageSizeParam = params.get("pageSize")
  const userLat = latParam ? Number(latParam) : null
  const userLng = lngParam ? Number(lngParam) : null
  // pageSize est plafonné à 10 par le serveur ; on lit la valeur demandée
  // côté client pour l'afficher et la renvoyer à chaque navigation.
  const pageFromUrl = Number.parseInt(pageParam ?? "1", 10)
  const pageSizeFromUrl = Number.parseInt(pageSizeParam ?? "10", 10)
  const page = Number.isFinite(pageFromUrl) && pageFromUrl >= 1 ? pageFromUrl : 1
  const pageSize =
    Number.isFinite(pageSizeFromUrl) && pageSizeFromUrl >= 1
      ? Math.min(10, pageSizeFromUrl)
      : 10

  const criteria = useMemo(
    () =>
      searchService.normalizeCriteria({
        brand: brand || undefined,
        format,
        zone: zone || undefined,
        lat: userLat != null && !Number.isNaN(userLat) ? userLat : null,
        lng: userLng != null && !Number.isNaN(userLng) ? userLng : null,
      }),
    [brand, format, zone, userLat, userLng]
  )

  const { data: session, isPending } = useSafeSession()
  const userId = session?.user?.id ?? null

  const [results, setResults] = useState<SearchResultItem[]>([])
  const [alternatives, setAlternatives] = useState<Alternative[]>([])
  const [fetchState, setFetchState] = useState<ViewState>("loading")
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined)
  const [settledRequestKey, setSettledRequestKey] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [isSearching, setIsSearching] = useState(false)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [overlay, setOverlay] = useState<DisponibiliteOverlayState>(CLOSED_OVERLAY)
  // Item sélectionné pour la modale de détail/réservation.
  // Stocké séparément de `results` afin que la modale s'ouvre même si l'item
  // n'est plus présent dans la liste courante (pagination, rechargement,
  // état vide/alternatives).
  const [modalItem, setModalItem] = useState<SearchResultItem | null>(null)
  const [, startTransition] = useTransition()
  const {
    state: geoState,
    location: geoLocation,
    request: requestGeo,
  } = useGeolocation()
  const searchAbortRef = useRef<AbortController | null>(null)
  const [pagination, setPagination] = useState<{
    page: number
    pageSize: number
    totalCount: number
    totalPages: number
    usedFallback?: boolean
  }>({
    page,
    pageSize,
    totalCount: 0,
    totalPages: 0,
  })

  const requestKey = useMemo(
    () =>
      JSON.stringify([
        brand,
        format,
        zone,
        userLat,
        userLng,
        page,
        pageSize,
        attempt,
        userLocation?.lat,
        userLocation?.lng,
      ]),
    [
      brand,
      format,
      zone,
      userLat,
      userLng,
      page,
      pageSize,
      attempt,
      userLocation?.lat,
      userLocation?.lng,
    ]
  )

  // Initialiser la position client depuis les paramètres URL (lat/lng)
  useEffect(() => {
    if (userLat != null && userLng != null && !userLocation) {
      setUserLocation({ lat: userLat, lng: userLng })
    }
  }, [userLat, userLng, userLocation])

  const state: ViewState =
    !isPending && !userId
      ? "auth"
      : settledRequestKey === requestKey
        ? fetchState
        : "loading"

  useEffect(() => {
    if (isPending || !userId) return

    // Annuler la requête précédente pour éviter qu'une réponse obsolète
    // écrase une recherche plus récente (race condition).
    const previousController = searchAbortRef.current
    if (previousController) {
      previousController.abort()
    }
    const controller = new AbortController()
    searchAbortRef.current = controller

    let cancelled = false
    let responseSequencer = 0
    const currentSeq = ++responseSequencer

    searchService
      .search(criteria, { page, pageSize, signal: controller.signal })
      .then((response: SearchResponse) => {
        // Ignorer les réponses obsolètes ou annulées.
        if (cancelled || currentSeq !== responseSequencer) return
        if (controller.signal.aborted) return
        const resultsWithDistance = response.results.map((item) => {
          if (item.distanceKm != null) return item
          return item
        })
        setResults(resultsWithDistance)
        setAlternatives(response.alternatives ?? [])
        const hasAlternatives = response.alternatives && response.alternatives.length > 0
        setFetchState(
          resultsWithDistance.length > 0
            ? "results"
            : hasAlternatives
              ? "alternatives"
              : "empty"
        )
        setSettledRequestKey(requestKey)
        setIsSearching(false)
        setPagination({
          page: response.page,
          pageSize: response.pageSize,
          totalCount: response.totalCount,
          totalPages: response.totalPages,
          usedFallback: response.usedFallback,
        })
        trackEvent({
          eventType: "search_results_viewed",
          path: "/resultats-recherche",
          metadata: { resultCount: response.count, brand, format, zone },
        })
      })
      .catch((error) => {
        if (cancelled || controller.signal.aborted) return
        // Si la requête a été annulée par l'AbortController, ne pas mettre à jour l'état
        if (error instanceof DOMException && error.name === "AbortError") {
          return
        }
        if (error instanceof SearchError) {
          const { code, status } = error
          if (code === "NETWORK_ERROR") {
            setFetchState("error")
            setErrorMessage("Impossible de joindre le serveur. Vérifiez votre connexion Internet, puis réessayez.")
          } else if (code === "AUTH_REQUIRED") {
            setFetchState("auth")
            setErrorMessage(error.message ?? "Votre session a expiré. Reconnectez-vous pour consulter vos résultats.")
          } else if (code === "SERVER_ERROR" || code === "SEARCH_FAILED") {
            setFetchState("error")
            setErrorMessage("La recherche n'a pas pu aboutir. Réessayez plus tard.")
          } else if (code === "INVALID_RESPONSE") {
            setFetchState("error")
            setErrorMessage("La réponse du serveur est invalide. Contactez l'administration.")
          } else {
            setFetchState("error")
            setErrorMessage(error.message ?? "Une erreur inattendue est survenue.")
          }
        } else {
          setFetchState("error")
          setErrorMessage("Impossible de joindre le serveur. Vérifiez votre connexion Internet, puis réessayez.")
        }
        setSettledRequestKey(requestKey)
        setIsSearching(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    criteria,
    page,
    pageSize,
    brand,
    format,
    zone,
    userLat,
    userLng,
    isPending,
    userId,
    attempt,
    requestKey,
  ])

  const pathname = usePathname()

  const handleSearch = useCallback(
    async (nextCriteria: SearchCriteria) => {
      trackEvent({
        eventType: "search_performed",
        path: pathname,
        metadata: {
          brand: nextCriteria.brand ?? "",
          format: nextCriteria.format ?? "",
          zone: nextCriteria.zone ?? "",
          lat: nextCriteria.lat ?? null,
          lng: nextCriteria.lng ?? null,
        },
      })
      setFetchState("loading")
      setErrorMessage(undefined)
      // Une nouvelle recherche referme la fenêtre et invalide la sélection.
      setOverlay(closeOverlay())
      setIsSearching(true)

      // On reste sur le chemin de tableau de bord courant (client, vendeur,
      // admin, collaborateur) au lieu de basculer vers le chemin canonique
      // /resultats-recherche qui redirigerait les non-clients vers l'accueil.
      const targetPath = pathname

      // Demander la géolocalisation pour inclure les coordonnées dans l'URL
      const geo = await requestGeo()
      if (geo) {
        nextCriteria = {
          ...nextCriteria,
          lat: geo.lat,
          lng: geo.lng,
        }
        setUserLocation({ lat: geo.lat, lng: geo.lng })
      }

      const nextUrl = searchService.buildResultsUrl(nextCriteria, targetPath)
      if (nextUrl === searchService.buildResultsUrl(criteria, targetPath)) {
        setAttempt((value) => value + 1)
        setIsSearching(false)
        return
      }

      startTransition(() => {
        router.replace(nextUrl, { scroll: false })
      })
    },
    [criteria, router, requestGeo, pathname]
  )

  const handlePageChange = useCallback(
    (newPage: number) => {
      if (newPage < 1 || newPage > pagination.totalPages) return
      // Rester sur le chemin de tableau de bord courant au lieu de basculer
      // vers /resultats-recherche (canonique, réservé aux clients).
      const targetPath = pathname
      const nextUrl = `${targetPath}?${new URLSearchParams({
        ...Object.fromEntries(new URLSearchParams(window.location.search)),
        page: String(newPage),
      })}`
      startTransition(() => {
        router.replace(nextUrl, { scroll: false })
      })
    },
    [pagination.totalPages, router, pathname]
  )

  // Une seule fenêtre superposée : l'état partagé porte la disponibilité
  // sélectionnée et l'étape affichée pour toutes les cartes.
  // modalItem est défini directement au clic (voir handleOpenDetails /
  // handleOpenReservation) pour éviter que la modale ne reste fermée quand
  // l'item n'est plus présent dans `results` (pagination, rechargement).

  const handleOpenDetails = useCallback((point: SearchResultItem) => {
    trackEvent({
      eventType: "availability_viewed",
      path: "/resultats-recherche",
      metadata: { zone: criteria.zone ?? "" },
    })
    setModalItem(point)
    setOverlay((current) => openDetails(current, point.disponibiliteId))
  }, [criteria.zone])

  const handleOpenReservation = useCallback((point: SearchResultItem) => {
    trackEvent({
      eventType: "reservation_clicked",
      path: "/resultats-recherche",
      metadata: { zone: criteria.zone ?? "" },
    })
    setModalItem(point)
    setOverlay((current) =>
      openReservation(current, point.disponibiliteId, point.quantity)
    )
  }, [criteria.zone])

  const handleOverlayStepChange = useCallback(
    (step: DisponibiliteOverlayState["step"]) => {
      setOverlay((current) => setOverlayStep(current, step))
    },
    []
  )

  const handleOverlayClose = useCallback(() => {
    setOverlay(closeOverlay())
    setModalItem(null)
  }, [])

  return (
    <div className="space-y-6">
      <SearchForm
        key={`${brand}|${format}|${zone}|${userLat}|${userLng}`}
        initialBrand={brand}
        initialFormat={format}
        initialZone={zone}
        isSubmitting={state === "loading"}
        onSearch={handleSearch}
      />

      <section className="space-y-4" aria-live="polite">
        {state === "auth" && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-4 py-12 text-center shadow-sm">
            <LogIn className="size-10 text-primary" aria-hidden />
            <p className="mt-4 text-base font-semibold text-foreground">
              Connectez-vous pour consulter vos résultats
            </p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              La recherche de disponibilités est réservée aux clients GazPoints.
            </p>
            <Button
              nativeButton={false}
              render={<Link href="/connexion" />}
              className="mt-6 h-11 w-full rounded-xl sm:w-auto"
            >
              Se connecter
            </Button>
          </div>
        )}

        {state === "loading" && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card px-4 py-14 text-center shadow-sm">
            <Search className="size-6 animate-spin text-primary" aria-hidden />
            <p className="text-sm text-muted-foreground">
              Recherche des disponibilités en cours…
            </p>
          </div>
        )}

        {state === "error" && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-4 py-12 text-center shadow-sm">
            <AlertCircle className="size-10 text-destructive" aria-hidden />
            <p className="mt-4 text-base font-semibold text-foreground">
              La recherche n'a pas pu aboutir
            </p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {errorMessage ?? "Vérifiez votre connexion, puis réessayez ou modifiez vos critères."}
            </p>
            <Button
              onClick={() => {
                setFetchState("loading")
                setAttempt((value) => value + 1)
              }}
              className="mt-6 h-11 w-full gap-2 rounded-xl sm:w-auto"
            >
              <RefreshCw className="size-4" aria-hidden />
              Réessayer
            </Button>
          </div>
        )}

        {state === "alternatives" ? (
          <section className="space-y-4">
            <div className="space-y-4">
              <h2 className="font-heading text-xl font-extrabold tracking-tight text-foreground">
                Points de vente de gaz à proximité
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Aucune disponibilité de bouteille n&rsquo;est actuellement signalée pour
                votre recherche. Voici des points de vente qui proposent des services
                d&rsquo;échange de bouteilles ou d&rsquo;achat de bouteilles de gaz
                complètes.
              </p>
              <div className="resultats-grid grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-4 md:gap-4 lg:gap-4 xl:gap-4">
                {alternatives.map((alt) => (
                  <ResultatAlternativeCard
                    key={alt.id}
                    id={alt.id}
                    name={alt.name}
                    district={alt.district}
                    address={alt.address}
                    phone={alt.phone}
                    services={alt.services}
                    ratingAverage={alt.ratingAverage}
                    ratingCount={alt.ratingCount}
                    badge={alt.badge}
                    distanceKm={alt.distanceKm ?? null}
                  />
                ))}
              </div>
              <div className="flex items-center justify-center gap-2 mt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    setFetchState("loading")
                    setAttempt((value) => value + 1)
                  }}
                  className="h-11 w-full gap-2 rounded-xl sm:w-auto"
                >
                  <RefreshCw className="size-4" aria-hidden />
                  Relancer la recherche
                </Button>
              </div>
            </div>
          </section>
        ) : state === "empty" ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-4 py-12 text-center shadow-sm">
            <Search className="size-10 text-primary" aria-hidden />
            <p className="mt-4 text-base font-semibold text-foreground">
              Aucune disponibilité trouvée pour le moment
            </p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Nous vous invitons à réessayer ultérieurement.
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setFetchState("loading")
                setAttempt((value) => value + 1)
              }}
              className="mt-6 h-11 w-full gap-2 rounded-xl sm:w-auto"
            >
              <RefreshCw className="size-4" aria-hidden />
              Relancer la recherche
            </Button>
          </div>
        ) : null}

        {state === "results" && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <h1 className="font-heading text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                Vos résultats de recherche
              </h1>
              {pagination.totalCount > 0 && (
                <p className="text-sm text-muted-foreground">
                  {`Affichage de ${((pagination.page - 1) * pagination.pageSize + 1)} à ${Math.min(pagination.page * pagination.pageSize, pagination.totalCount)} sur ${pagination.totalCount} résultat${pagination.totalCount > 1 ? "s" : ""}`}
                  {pagination.usedFallback && (
                    <span className="ml-2 px-2 py-0.5 text-xs bg-amber-100 text-amber-800 rounded-full">
                      Affichage des points avec services (échange/vente)
                    </span>
                  )}
                </p>
              )}
            </div>
            <div className="resultats-grid grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-4 md:gap-4 lg:gap-4 xl:gap-4">
              {results.map((point) => {
                const isOwnPoint =
                  session?.user?.role === "vendor" &&
                  session?.user?.id !== null &&
                  session?.user.id === point.vendorId
                const handleItineraire = () => {
                  const query = [point.name, point.address, point.district]
                    .filter(Boolean)
                    .join(", ")
                    .trim()
                  if (!query) return
                  window.open(
                    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`,
                    "_blank",
                    "noopener,noreferrer",
                  )
                }
                return (
                  <ResultatRechercheCard
                    key={point.id}
                    id={point.id}
                    name={point.name}
                    district={point.district}
                    address={point.address}
                    brand={point.brand}
                    format={point.format}
                    status={point.status}
                    disponibiliteId={point.disponibiliteId}
                    vendorId={point.vendorId}
                    isOwnPoint={isOwnPoint}
                    price={point.price ?? null}
                    ratingAverage={point.ratingAverage}
                    ratingCount={point.ratingCount}
                    badge={point.badge}
                    distanceKm={point.distanceKm ?? null}
                    onVoirDisponibilite={() => handleOpenDetails(point)}
                    onReserver={() => handleOpenReservation(point)}
                    onItineraire={handleItineraire}
                  />
                )
              })}
            </div>
            {/* Pagination avec numéros de pages */}
            {pagination.totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-1 px-4 py-4 border-t border-border">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1}
                >
                  <ChevronLeft className="size-4 mr-1" aria-hidden />
                  Précédent
                </Button>
                {/* Numéros de pages : afficher jusqu'à 5 pages autour de la page courante */}
                {(() => {
                  const pages: number[] = []
                  const showPages = 5
                  let start = Math.max(1, pagination.page - Math.floor(showPages / 2))
                  let end = Math.min(pagination.totalPages, start + showPages - 1)
                  if (end - start < showPages - 1) {
                    start = Math.max(1, end - showPages + 1)
                  }
                  for (let i = start; i <= end; i++) {
                    pages.push(i)
                  }
                  return pages.map((p) => (
                    <Button
                      key={p}
                      variant={p === pagination.page ? "default" : "outline"}
                      size="sm"
                      onClick={() => handlePageChange(p)}
                      className={cn(
                        "w-9 h-9",
                        p === pagination.page &&
                          "bg-primary text-primary-foreground shadow-sm",
                      )}
                    >
                      {p}
                    </Button>
                  ))
                })()}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page >= pagination.totalPages}
                >
                  Suivant
                  <ChevronRight className="size-4 ml-1" aria-hidden />
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      {modalItem && (
        <DisponibiliteModal
          key={modalItem.disponibiliteId}
          item={modalItem}
          step={overlay.step}
          quantity={overlay.quantity}
          onStepChange={handleOverlayStepChange}
          onQuantityChange={(quantity) =>
            setOverlay((current) =>
              setReservationQuantity(current, quantity, modalItem.quantity)
            )
          }
          onClose={handleOverlayClose}
        />
      )}
    </div>
  )
}
