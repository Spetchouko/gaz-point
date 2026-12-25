"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle,
  Loader2,
  MapPin,
  Navigation,
  Package,
  Phone,
  RotateCcw,
  Truck,
  X,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { availabilityBadgeClass, formatPrice } from "@/lib/gaz"
import { useSafeSession } from "@/lib/auth-session"
import type { AvailabilityStatus } from "@/db/schema"
import {
  buildDisponibiliteView,
  listDisponibiliteServices,
  phoneHref,
  type DisponibiliteApiData,
  type DisponibiliteServiceKey,
  type DisponibiliteServiceOption,
} from "@/lib/disponibilite-view"
import type { SearchResultItem } from "@/lib/search-service"
import { cn } from "@/lib/utils"

/**
 * Détecte si l'écran est dans une gamme mobile (bottom sheet).
 * Breakpoint : 767px (juste avant "sm" de Tailwind).
 */
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false)
  const mountedRef = useRef(false)

  useEffect(() => {
    if (mountedRef.current) return
    mountedRef.current = true

    const mq = window.matchMedia("(max-width: 767px)")
    setIsMobile(mq.matches)

    const handler = (event: MediaQueryListEvent) => {
      setIsMobile(event.matches)
    }
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, [])

  return isMobile
}

/**
 * Gestion du focus et du verrouillage de défilement pour les modales.
 * Empêche le défilement de la page arrière quand une modale est ouverte.
 */
function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return
    const originalOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = "hidden"
    document.body.style.overflow = "hidden"
    return () => {
      document.documentElement.style.overflow = originalOverflow
      document.body.style.overflow = ""
    }
  }, [locked])
}

type DisponibiliteDetailModalProps = {
  item: SearchResultItem
  onClose: () => void
  onReserve: () => void
}

function DetailHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-heading text-lg font-extrabold tracking-tight text-foreground">
        Détail de disponibilité
      </h2>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={onClose}
        aria-label="Fermer le détail de disponibilité"
      >
        <X className="size-4" aria-hidden />
        <span className="sr-only">Fermer</span>
      </Button>
    </div>
  )
}

function BrandPresentation({
  brand,
  format,
  statusLabel,
  status,
}: {
  brand: string | null
  format: string | null
  statusLabel: string
  status: string | null
}) {
  const statusKey: AvailabilityStatus =
    (status === "disponible" ||
    status === "a_confirmer" ||
    status === "indisponible") ? status : "indisponible"

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-700 border border-green-100">
          <Package className="size-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-base font-bold tracking-tight text-foreground">
            {brand ?? "Marque non renseignée"}
          </p>
          {format && (
            <p className="mt-0.5 text-sm text-muted-foreground">
              Format&nbsp;: {format}
            </p>
          )}
        </div>
      </div>
      <Badge
        variant="outline"
        className={cn(
          "whitespace-nowrap",
          availabilityBadgeClass[statusKey],
        )}
      >
        {statusLabel}
      </Badge>
    </div>
  )
}

interface PointDeVenteSectionProps {
  depotName: string
  localisation: string
  phone: string | null
  callableHref: string | null
  mapsHref: string
}

function PointDeVenteSection({
  depotName,
  localisation,
  phone,
  callableHref,
  mapsHref,
}: PointDeVenteSectionProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Point de vente
        </h3>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-semibold text-foreground">{depotName}</p>
        <p className="flex items-start gap-1.5 text-sm text-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0">{localisation || "Localisation non renseignée"}</span>
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {callableHref ? (
            <>
              <a href={callableHref} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-foreground transition-colors hover:bg-muted">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5 text-xs"
                >
                  <Phone className="size-3.5 text-primary" aria-hidden />
                  Appeler le dépôt
                </Button>
              </a>
              <span className="break-all text-xs text-foreground">{phone}</span>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">
              Téléphone non renseigné
            </span>
          )}
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-foreground transition-colors hover:bg-muted"
          >
            <Navigation className="size-3.5 text-primary" aria-hidden />
            Itinéraire
          </a>
        </div>
      </div>
    </section>
  )
}

interface ServicesSectionProps {
  services: DisponibiliteServiceOption[]
  view: {
    format: string | null
    services: {
      exchangeTarifs: { brand: string; format: string; price: number }[]
      gasSaleTarifs: { brand: string; format: string; price: number }[]
      deliveryFeeLabel: string | null
      exchangeFeeLabel: string | null
      gasSaleFeeLabel: string | null
    }
  }
}

const SERVICE_ICONS: Record<DisponibiliteServiceKey, typeof Package> = {
  delivery: Truck,
  exchange: RotateCcw,
  gasSale: Package,
}

function ServicesSection({
  services,
  view,
}: ServicesSectionProps) {
  if (services.length === 0) {
    return (
      <section className="space-y-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Services disponibles
        </h3>
        <p className="text-sm text-muted-foreground">
          Aucun service configuré pour ce point de vente.
        </p>
      </section>
    )
  }

  return (
    <section className="space-y-2">
      <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Services disponibles
      </h3>
      <div className="flex flex-wrap gap-2">
        {services.map((service) => {
          const Icon = SERVICE_ICONS[service.key]
          const tarifPourFormat =
            service.tarifs?.find((t) => t.format === view.format) ??
            view.services.exchangeTarifs.find((t) => t.format === view.format) ??
            view.services.gasSaleTarifs.find((t) => t.format === view.format)

          return (
            <span
              key={service.key}
              className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white shadow-sm"
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {service.label}
              {tarifPourFormat ? (
                <span className="text-green-100">
                  · {formatPrice(tarifPourFormat.price)}
                </span>
              ) : service.detail ? (
                <span className="text-green-100">· {service.detail}</span>
              ) : null}
            </span>
          )
        })}
      </div>
    </section>
  )
}

export default function DisponibiliteDetailModal({
  item,
  onClose,
  onReserve,
}: DisponibiliteDetailModalProps) {
  const isMobile = useIsMobile()
  const [detail, setDetail] = useState<DisponibiliteApiData | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const { data: session } = useSafeSession()

  const currentUserId = session?.user?.id ?? null
  const currentUserRole = session?.user?.role ?? null

  const view = useMemo(
    () => buildDisponibiliteView(item, detail),
    [item, detail]
  )

  const availableServices = useMemo(
    () => listDisponibiliteServices(view),
    [view]
  )

  const isOwnPoint =
    currentUserRole === "vendor" &&
    currentUserId !== null &&
    currentUserId === view.vendorId

  const callableHref = phoneHref(view.phone)

  const mapsDestination = [view.depotName, view.localisation]
    .filter(Boolean)
    .join(", ")
  const mapsHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapsDestination)}`

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false

    async function loadDetail() {
      try {
        setLoadingDetail(true)
        setLoadError(null)
        const response = await fetch(
          `/api/disponibilite/${encodeURIComponent(item.disponibiliteId)}`,
          {
            headers: { Accept: "application/json" },
            cache: "no-store",
            signal: controller.signal,
          }
        )
        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? "Disponibilité introuvable"
              : "Détails indisponibles pour le moment"
          )
        }
        const payload = (await response.json()) as DisponibiliteApiData
        if (!payload?.disponibilite || !payload?.pointDeVente) {
          throw new Error("Réponse inattendue du serveur")
        }
        if (!cancelled) setDetail(payload)
      } catch (error) {
        if (!cancelled && !controller.signal.aborted) {
          setLoadError(
            error instanceof Error ? error.message : "Impossible de charger les détails"
          )
        }
      } finally {
        if (!cancelled) setLoadingDetail(false)
      }
    }

    void loadDetail()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [item.disponibiliteId])

  const isReservable =
    view.isReservable && !isOwnPoint

  const handleReserve = useCallback(() => {
    if (!isReservable) return
    onReserve()
  }, [isReservable, onReserve])

  // Empêche le défilement de la page arrière quand la modale est ouverte
  useBodyScrollLock(true)

  const headerContent = (
    <>
      <SheetTitle className="text-left">
        Détail de disponibilité
      </SheetTitle>
      <SheetDescription className="text-left">
        {view.depotName}
      </SheetDescription>
    </>
  )

  const content = (
    <div className="space-y-5">
      {loadingDetail && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Actualisation des détails…
        </p>
      )}

      {!loadingDetail && loadError && (
        <p className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive" role="alert">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {loadError}
          — informations affichées à partir du résultat de recherche.
        </p>
      )}

      {!loadingDetail && (
        <>
          <BrandPresentation
            brand={view.brand}
            format={view.format}
            statusLabel={view.statusLabel}
            status={view.status}
          />

          <PointDeVenteSection
            depotName={view.depotName}
            localisation={view.localisation}
            phone={view.phone}
            callableHref={callableHref}
            mapsHref={mapsHref}
          />

          <ServicesSection services={availableServices} view={view} />

          {view.conditions.length > 0 && (
            <section className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Conditions renseignées par le vendeur
              </p>
              <ul className="space-y-1.5 rounded-xl border border-border bg-muted/20 p-3 text-xs text-foreground">
                {view.conditions.map((condition) => (
                  <li key={condition} className="flex gap-2">
                    <span className="text-primary" aria-hidden>
                      •
                    </span>
                    {condition}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!view.isReservable && (
            <p className="text-xs text-muted-foreground text-center">
              Cette disponibilité n'est plus réservable.
            </p>
          )}

          {isReservable && (
            <Button
              type="button"
              onClick={handleReserve}
              className="w-full h-11 gap-2 text-sm font-semibold shadow-sm shadow-green-200/60 hover:shadow-green-300/80 transition-all"
            >
              <Package className="size-4" aria-hidden />
              Réserver cette disponibilité
            </Button>
          )}
        </>
      )}
    </div>
  )

  const sheetOrDialog = isMobile ? (
    <Sheet open onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl border border-border bg-background p-6 max-h-[90dvh] overscroll-contain"
        showCloseButton={false}
      >
        <div className="flex justify-center mb-2">
          <div className="size-3.5 rounded-full bg-muted" />
        </div>
        <SheetHeader className="pb-2">
          <Button
            type="button"
            variant="ghost"
            className="absolute right-3 top-3 h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={onClose}
            aria-label="Fermer le détail de disponibilité"
          >
            <X className="size-4" aria-hidden />
            Fermer
          </Button>
          {headerContent}
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-4">
          {content}
        </div>
      </SheetContent>
    </Sheet>
  ) : (
    <Dialog
      open
      onOpenChange={(open) => { if (!open) onClose() }}
    >
      <DialogContent
        className="max-w-[480px] max-h-[85vh] overflow-y-auto rounded-2xl border border-border bg-background p-0 shadow-lg"
        showCloseButton={false}
      >
        <DialogHeader className="shrink-0 px-6 pt-6 pb-4 border-b border-border">
          <div className="flex items-center justify-between gap-2 mb-1">
            <DialogTitle className="font-heading text-lg font-extrabold tracking-tight text-foreground">
              Détail de disponibilité
            </DialogTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Fermer le détail de disponibilité"
            >
              <X className="size-4" aria-hidden />
              <span className="sr-only">Fermer</span>
            </Button>
          </div>
          <DialogDescription className="truncate text-sm text-muted-foreground">
            {view.depotName}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {content}
        </div>
      </DialogContent>
    </Dialog>
  )

  return sheetOrDialog
}
