"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Loader2,
  MapPin,
  Package,
  RotateCcw,
  Truck,
  X,
} from "lucide-react"
import { requestJson } from "@/lib/client-request"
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
  SheetHeader,
} from "@/components/ui/sheet"
import { formatPrice } from "@/lib/gaz"
import { useSafeSession } from "@/lib/auth-session"
import { createClientReservation } from "@/lib/client-reservation"
import type { ClientReservationResult } from "@/lib/client-reservation"
import {
  MAX_RESERVATION_QUANTITY,
  normalizeReservationQuantity,
} from "@/lib/disponibilite-overlay"
import {
  buildDisponibiliteView,
  listDisponibiliteServices,
  type DisponibiliteApiData,
  type DisponibiliteServiceKey,
} from "@/lib/disponibilite-view"
import type { SearchResultItem } from "@/lib/search-service"
import {
  calculateDepotTotal,
  RESERVATION_UNIT_AMOUNT,
  DELIVERY_FEE_PER_ORDER,
} from "@/lib/reservation-amount"
import { copyReservationCode } from "@/lib/reservation-clipboard"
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

const SERVICE_ICONS: Record<DisponibiliteServiceKey, typeof Package> = {
  delivery: Truck,
  exchange: RotateCcw,
  gasSale: Package,
}

type ReservationStep = "selection" | "confirmation"

type DisponibiliteReservationModalProps = {
  item: SearchResultItem
  onClose: () => void
  onConfirmed?: (result: ClientReservationResult) => void
}

function ReservationHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-heading text-lg font-extrabold tracking-tight text-foreground">
        Réserver du gaz
      </h2>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={onClose}
        aria-label="Fermer la réservation"
      >
        <X className="size-4" aria-hidden />
        <span className="sr-only">Fermer</span>
      </Button>
    </div>
  )
}

function RecapitulatifCard({
  brand,
  format,
  depotName,
  localisation,
}: {
  brand: string | null
  format: string | null
  depotName: string
  localisation: string
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Récapitulatif
        </h3>
      </div>

      <div className="rounded-xl border border-border bg-background p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-700 border border-green-100">
            <Package className="size-4" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-sm font-bold tracking-tight text-foreground">
              {brand ?? "—"} {format ?? ""}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {depotName}
            </p>
            <p className="flex items-start gap-1.5 text-xs text-foreground">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0">{localisation}</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

function ServiceSelectionCard({
  service,
  isSelected,
  view,
  onSelect,
}: {
  service: { key: DisponibiliteServiceKey; label: string; detail: string | null; tarifs?: { brand: string; format: string; price: number }[] }
  isSelected: boolean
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
  onSelect: (key: DisponibiliteServiceKey) => void
}) {
  const Icon = SERVICE_ICONS[service.key]

  const tarifPourFormat = service.tarifs?.find((t) => t.format === view.format)
  const priceLabel =
    tarifPourFormat ? formatPrice(tarifPourFormat.price) : service.detail

  return (
    <Button
      type="button"
      variant="outline"
      size="default"
      onClick={() => onSelect(service.key)}
      disabled={isSelected}
      className={cn(
        "flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all duration-200",
        isSelected
          ? "border-green-600 bg-green-50 ring-1 ring-green-600"
          : "border-border hover:border-green-600/50 hover:bg-green-50/30"
      )}
    >
      <Icon className="size-5 shrink-0 text-green-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold text-foreground">{service.label}</p>
          {priceLabel && (
            <span className="text-sm font-semibold text-green-700">
              {priceLabel}
            </span>
          )}
        </div>
        {service.detail && !tarifPourFormat && (
          <p className="mt-0.5 text-xs text-green-700">{service.detail}</p>
        )}
      </div>
      {isSelected ? (
        <Check className="size-4 shrink-0 text-green-600" aria-hidden />
      ) : null}
    </Button>
  )
}

function TotalBreakdown({
  breakdown,
  total,
  hasDelivery,
}: {
  breakdown: { label: string; amount: number }[]
  total: number
  hasDelivery: boolean
}) {
  return (
    <section className="space-y-3 rounded-xl border border-green-200 bg-green-50 p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">
        Montant à payer au dépôt
      </p>

      <div className="space-y-1.5 text-sm">
        {breakdown.map((item, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-2 py-1 px-2 rounded bg-white/60 border border-green-100/50"
          >
            <span className="text-foreground truncate">{item.label}</span>
            <span className="font-medium text-foreground whitespace-nowrap ml-2">
              {formatPrice(item.amount)}
            </span>
          </div>
        ))}

        <div className="flex items-center justify-between border-t border-green-200/60 pt-2 text-base font-semibold">
          <span className="text-foreground">Total à payer au dépôt</span>
          <span className="text-green-700">{formatPrice(total)}</span>
        </div>
      </div>

      <p className="text-[10px] leading-relaxed text-green-700 text-center">
        Le paiement s'effectue directement auprès du vendeur, au dépôt, après
        présentation de votre numéro de réservation GazPoints.
      </p>
    </section>
  )
}

export default function DisponibiliteReservationModal({
  item,
  onClose,
  onConfirmed,
}: DisponibiliteReservationModalProps) {
  const isMobile = useIsMobile()
  const [detail, setDetail] = useState<DisponibiliteApiData | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [reservation, setReservation] = useState<ClientReservationResult | null>(null)
  const [selectedServiceKeys, setSelectedServiceKeys] = useState<DisponibiliteServiceKey[]>([])
  const [quantity, setQuantity] = useState(1)
  const [step, setStep] = useState<ReservationStep>("selection")

  const { data: session } = useSafeSession()

  const currentUserId = session?.user?.id ?? null
  const currentUserRole = session?.user?.role ?? null

  const view = useMemo(() => buildDisponibiliteView(item, detail), [item, detail])
  const availableServices = useMemo(() => listDisponibiliteServices(view), [view])

  // Charger le détail de la disponibilité depuis l'API (avec timeout pour éviter
  // un chargement infini si le serveur ne répond pas).
  const detailAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!item.disponibiliteId) {
      setLoadingDetail(false)
      return
    }

    const previousController = detailAbortRef.current
    if (previousController) {
      previousController.abort()
    }
    const controller = new AbortController()
    detailAbortRef.current = controller

    let cancelled = false

    async function loadDetail() {
      try {
        setLoadingDetail(true)
        setLoadError(null)
        const payload = await requestJson<DisponibiliteApiData>(
          `/api/disponibilite/${encodeURIComponent(item.disponibiliteId)}`,
          {
            method: "GET",
            headers: { Accept: "application/json" },
            cache: "no-store",
            signal: controller.signal,
          },
          { timeoutMs: 10_000 }
        )
        if (!cancelled && !controller.signal.aborted) {
          if (payload?.disponibilite && payload?.pointDeVente) {
            setDetail(payload)
          } else {
            setLoadError("Réponse inattendue du serveur")
          }
        }
      } catch (error) {
        if (!cancelled && !controller.signal.aborted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Impossible de charger les détails"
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

  const isOwnPoint =
    currentUserRole === "vendor" &&
    currentUserId !== null &&
    currentUserId === view.vendorId

  const maxQuantity = normalizeReservationQuantity(
    MAX_RESERVATION_QUANTITY,
    view.availableQuantity
  )

  // Service principal sélectionné (exchange OU gasSale, pas les deux)
  const mainService = selectedServiceKeys.find(
    (k) => k === "exchange" || k === "gasSale"
  ) ?? null
  const hasDelivery = selectedServiceKeys.includes("delivery")

  const handleMainServiceChange = useCallback(
    (serviceKey: "exchange" | "gasSale" | null) => {
      setSelectedServiceKeys((current) => {
        const filtered = current.filter((k) => k !== "exchange" && k !== "gasSale")
        if (serviceKey) return [...filtered, serviceKey]
        return filtered
      })
    },
    []
  )

  const handleDeliveryToggle = useCallback(() => {
    setSelectedServiceKeys((current) =>
      current.includes("delivery")
        ? current.filter((k) => k !== "delivery")
        : [...current, "delivery"]
    )
  }, [])

  // Tarifs pour le format sélectionné
  const exchangeTarif = view.services.exchangeTarifs.find(
    (t) => t.format === view.format
  )
  const gasSaleTarif = view.services.gasSaleTarifs.find(
    (t) => t.format === view.format
  )
  const exchangeFee = exchangeTarif ? exchangeTarif.price : 0
  const gasSaleFee = gasSaleTarif ? gasSaleTarif.price : 0
  const gasPrice = view.priceLabel ? parseInt(view.priceLabel.replace(/\D/g, "")) : 0

  // Calcul du total à payer au dépôt
  const servicesTotal = useMemo(() => {
    const applicableExchangeFee = mainService === "exchange" ? exchangeFee : 0
    const applicableGasSaleFee = mainService === "gasSale" ? gasSaleFee : 0
    const applicableDeliveryFee = hasDelivery ? DELIVERY_FEE_PER_ORDER : 0

    const serviceType =
      mainService === "gasSale" || mainService === "exchange"
        ? mainService
        : "recharge"

    const depotTotal = calculateDepotTotal({
      serviceType,
      gasPrice: gasPrice > 0 ? gasPrice : null,
      quantity,
      exchangeFee: applicableExchangeFee > 0 ? applicableExchangeFee : null,
      gasSaleFee: applicableGasSaleFee > 0 ? applicableGasSaleFee : null,
      deliveryFee: applicableDeliveryFee > 0 ? applicableDeliveryFee : null,
    })

    const breakdown: { label: string; amount: number }[] = []

    if (serviceType === "gasSale") {
      if (gasSaleFee > 0) {
        breakdown.push({
          label: `Bouteille de gaz complète (${view.format ?? ""}) × ${quantity}`,
          amount: gasSaleFee * quantity,
        })
      }
    } else if (serviceType === "exchange") {
      const effectiveGasPrice = gasPrice > 0 ? gasPrice : 6500
      breakdown.push({
        label: `Recharge gaz (${view.format ?? ""}) × ${quantity}`,
        amount: effectiveGasPrice * quantity,
      })
      if (exchangeFee > 0) {
        breakdown.push({
          label: `Frais d'échange/consigne × ${quantity}`,
          amount: exchangeFee * quantity,
        })
      }
    } else {
      const effectiveGasPrice = gasPrice > 0 ? gasPrice : 6500
      breakdown.push({
        label: `Recharge gaz (${view.format ?? ""}) × ${quantity}`,
        amount: effectiveGasPrice * quantity,
      })
    }

    breakdown.push({
      label: `Frais de réservation (${RESERVATION_UNIT_AMOUNT.toLocaleString("fr-FR")} FCFA × ${quantity})`,
      amount: RESERVATION_UNIT_AMOUNT * quantity,
    })

    if (hasDelivery) {
      breakdown.push({
        label: "Livraison à domicile (forfait)",
        amount: DELIVERY_FEE_PER_ORDER,
      })
    }

    return { total: depotTotal ?? 0, breakdown }
  }, [mainService, hasDelivery, quantity, gasPrice, exchangeFee, gasSaleFee, view.format])

  const clientName = session?.user?.name?.trim() || "Non renseigné"
  const clientEmail = session?.user?.email?.trim() || "Non renseigné"
  const clientPhone = session?.user?.phoneNumber?.trim() || "Non renseigné"

  const isReservable = view.isReservable && !isOwnPoint

  const handleConfirm = useCallback(async () => {
    if (!session?.user) {
      setSubmitError("Connectez-vous pour réserver cette bouteille.")
      return
    }
    if (!isReservable) {
      setSubmitError("Cette disponibilité n'est plus réservable.")
      return
    }
    if (quantity < 1 || quantity > maxQuantity) {
      setSubmitError(`Choisissez une quantité entre 1 et ${maxQuantity}.`)
      return
    }
    if (!view.brand || !view.format) {
      setSubmitError("Cette disponibilité ne précise pas la marque et le format.")
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const result = await createClientReservation({
        disponibiliteId: item.disponibiliteId,
        brand: view.brand,
        format: view.format,
        quantity,
        amountType: "reservation",
        serviceType: mainService === "gasSale" || mainService === "exchange" ? mainService : "recharge",
      })
      setReservation(result)
      setStep("confirmation")
      onConfirmed?.(result)
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "La réservation n'a pas pu être créée"
      )
    } finally {
      setSubmitting(false)
    }
  }, [
    item.disponibiliteId,
    maxQuantity,
    quantity,
    session?.user,
    view.brand,
    view.format,
    isReservable,
    mainService,
    onConfirmed,
  ])

  // Empêche le défilement de la page arrière
  useBodyScrollLock(true)

  // Quand la disponibilité n'est plus réservable, bloquer la confirmation
  useEffect(() => {
    if (!view.isReservable && step === "selection") {
      setSubmitError("Cette disponibilité n'est plus réservable.")
    }
  }, [view.isReservable, step])

  const selectionContent = (
    <div className="space-y-5">
      {loadingDetail && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Chargement des détails…
        </p>
      )}

      {!loadingDetail && loadError && (
        <p className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive" role="alert">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {loadError}
        </p>
      )}

      {!loadingDetail && (
        <>
          <RecapitulatifCard
            brand={view.brand}
            format={view.format}
            depotName={view.depotName}
            localisation={view.localisation}
          />

          {/* Sélection du service */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Choisir un service
              </h3>
            </div>

            <div className="space-y-2">
              {availableServices.map((service) => {
                const isSelected = selectedServiceKeys.includes(service.key)
                // Ne pas permettre d'exchange et gasSale simultanément
                const canSelect =
                  !isSelected &&
                  service.key !== "exchange" &&
                  service.key !== "gasSale"
                  ? true
                  : service.key === "delivery" ||
                    (mainService === null && (service.key === "exchange" || service.key === "gasSale")) ||
                    mainService === service.key

                return (
                  <ServiceSelectionCard
                    key={service.key}
                    service={service}
                    isSelected={isSelected}
                    view={view}
                    onSelect={canSelect ? (key) => {
                      if (key === "delivery") {
                        handleDeliveryToggle()
                      } else {
                        handleMainServiceChange(key)
                      }
                    } : () => {}}
                  />
                )
              })}
            </div>
          </section>

          {/* Résumé de la sélection */}
          <div className="rounded-xl border border-border bg-muted/50 p-4">
            <p className="text-xs font-medium text-muted-foreground mb-2">
              Sélection actuelle
            </p>
            <p className="text-sm text-foreground">
              {mainService === "exchange"
                ? "Échange de bouteille"
                : mainService === "gasSale"
                  ? "Achat de bouteille complète"
                  : hasDelivery
                    ? "Livraison uniquement"
                    : "Sélectionnez un service"}{" "}
              {hasDelivery ? "+ Livraison à domicile" : ""}
            </p>
          </div>

          {view.priceLabel && (
            <TotalBreakdown
              breakdown={servicesTotal.breakdown}
              total={servicesTotal.total}
              hasDelivery={hasDelivery}
            />
          )}

          <div className="grid gap-2 rounded-xl border border-border p-4 text-xs sm:grid-cols-2">
            <div>
              <p className="text-muted-foreground">Nom</p>
              <p className="font-medium text-foreground">{clientName}</p>
            </div>
            <div>
              <p className="text-muted-foreground">E-mail</p>
              <p className="break-all font-medium text-foreground">{clientEmail}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Téléphone</p>
              <p className="font-medium text-foreground">{clientPhone}</p>
            </div>
          </div>

          {submitError && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {submitError}
            </p>
          )}

          {!isReservable && (
            <p className="text-xs text-muted-foreground text-center">
              Cette disponibilité n'est plus réservable.
            </p>
          )}
        </>
      )}
    </div>
  )

  const confirmationContent = (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-green-600" aria-hidden />
        <div>
          <p className="text-sm font-semibold text-foreground">
            Votre réservation a été enregistrée avec succès&nbsp;!
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Présentez ce numéro au vendeur pour récupérer votre réservation
            et régler directement au dépôt.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-green-200 bg-green-50/50 p-4 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">
          Numéro de réservation
        </p>
        <p className="mt-2 select-all font-mono text-xl font-bold tracking-widest text-foreground">
          {reservation?.code}
        </p>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Clock3 className="size-3.5" aria-hidden />
          Valable jusqu'au{" "}
          {reservation?.expiresAt
            ? new Date(reservation.expiresAt).toLocaleString("fr-FR")
            : "—"}
        </p>
      </div>

      <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
        <p>
          <span className="font-semibold text-foreground">Point de vente : </span>
          {reservation?.pointName}
        </p>
        <p>
          <span className="font-semibold text-foreground">Bouteille : </span>
          {reservation?.brand} {reservation?.format}
        </p>
        <p>
          <span className="font-semibold text-foreground">Quantité : </span>
          {reservation?.quantity}
        </p>
        <p>
          <span className="font-semibold text-foreground">
            Montant à régler au dépôt :
          </span>{" "}
          {formatPrice(reservation?.depotAmount ?? 0)}
        </p>
      </div>
    </div>
  )

  const content = step === "confirmation" ? confirmationContent : selectionContent

  const footerContent =
    step === "confirmation" ? (
      <>
        <Button
          type="button"
          variant="outline"
          onClick={() => void copyReservationCode(reservation?.code ?? "")}
          disabled={!reservation?.code}
          className="h-11 gap-2 text-sm font-semibold sm:px-5"
        >
          {reservation?.code ? (
            <Copy className="size-4" aria-hidden />
          ) : (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          )}
        </Button>
        <Button
          type="button"
          onClick={onClose}
          className="h-11 flex-1 gap-2 text-sm font-semibold sm:flex-none sm:px-6"
        >
          Fermer
        </Button>
      </>
    ) : (
      <>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={submitting}
          className="h-11 gap-2 text-sm font-semibold sm:px-5"
        >
          Annuler
        </Button>
        <Button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={
            submitting ||
            !session?.user ||
            !isReservable ||
            quantity < 1 ||
            quantity > maxQuantity ||
            !view.brand ||
            !view.format
          }
          className="h-11 flex-1 gap-2 text-sm font-semibold sm:flex-none sm:px-6 shadow-sm shadow-green-200/60 hover:shadow-green-300/80 transition-all"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Préparation…
            </>
          ) : (
            <>
              <Package className="size-4" aria-hidden />
              Confirmer la réservation
            </>
          )}
        </Button>
      </>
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
            aria-label="Fermer la réservation"
          >
            <X className="size-4" aria-hidden />
            Fermer
          </Button>
          <ReservationHeader onClose={onClose} />
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-4">
          {content}
        </div>
        <div className="border-t border-border bg-muted/20 px-6 py-4">
          {footerContent}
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
              Réserver du gaz
            </DialogTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Fermer la réservation"
            >
              <X className="size-4" aria-hidden />
              <span className="sr-only">Fermer</span>
            </Button>
          </div>
          <DialogDescription className="text-sm text-muted-foreground">
            {view.depotName}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {content}
        </div>
        <div className="border-t border-border bg-muted/20 px-6 py-4">
          {footerContent}
        </div>
      </DialogContent>
    </Dialog>
  )

  return sheetOrDialog
}
