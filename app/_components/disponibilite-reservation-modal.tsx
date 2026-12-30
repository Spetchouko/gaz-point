"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react"
import {
  AlertCircle,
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
  SheetTitle,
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
  formatServicePrice,
  getMainService,
  hasDeliverySelected,
  toggleDisponibiliteService,
} from "@/lib/disponibilite-selection"
import {
  buildDisponibiliteView,
  type DisponibiliteApiData,
  type DisponibiliteServiceKey,
} from "@/lib/disponibilite-view"
import type { SearchResultItem } from "@/lib/search-service"
import {
  calculateDepotTotal,
  DELIVERY_FEE_PER_ORDER,
  RESERVATION_UNIT_AMOUNT,
} from "@/lib/reservation-amount"
import { copyReservationCode } from "@/lib/reservation-clipboard"
import { cn } from "@/lib/utils"
import { requestJson } from "@/lib/client-request"
import { toast } from "sonner"

type ChoiceOption = {
  key: DisponibiliteServiceKey
  label: string
  Icon: typeof Package
}

const SERVICE_OPTIONS: readonly ChoiceOption[] = [
  { key: "delivery", label: "Livraison à domicile", Icon: Truck },
  { key: "exchange", label: "Échange de bouteille", Icon: RotateCcw },
  { key: "gasSale", label: "Achat de bouteille complète", Icon: Package },
]

const MOBILE_QUERY = "(max-width: 767px)"

function subscribeToMobile(handler: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY)
  mq.addEventListener("change", handler)
  return () => mq.removeEventListener("change", handler)
}

function useIsMobile() {
  return useSyncExternalStore(
    subscribeToMobile,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false
  )
}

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

/** Carte de choix unique partagée par les deux sections (besoin et services). */
function ChoiceCard({
  label,
  priceLabel,
  Icon,
  isSelected,
  onToggle,
}: {
  label: string
  priceLabel?: string
  Icon: typeof Package
  isSelected: boolean
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={isSelected}
      onClick={onToggle}
      className={cn(
        "h-auto w-full min-w-0 whitespace-normal rounded-xl border px-3 py-3 text-center transition-all duration-200",
        isSelected
          ? "border-green-600 bg-green-50 ring-1 ring-green-600"
          : "border-border hover:border-green-600/50 hover:bg-green-50/30"
      )}
    >
      <span className="flex min-w-0 w-full flex-col items-center justify-center gap-1">
        <Icon className="size-5 shrink-0 text-green-600" aria-hidden />
        <span className="w-full break-words text-sm font-bold leading-snug text-foreground">
          {label}
        </span>
        {priceLabel ? (
          <span className="text-xs font-semibold text-green-700">
            {priceLabel}
          </span>
        ) : null}
      </span>
    </Button>
  )
}

function QuantitySelector({
  quantity,
  maxQuantity,
  onChange,
}: {
  quantity: number
  maxQuantity: number
  onChange: (q: number) => void
}) {
  return (
    <section
      aria-label="Quantité de bouteilles"
      className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-2.5"
    >
      <span className="text-sm font-semibold text-foreground">
        Quantité de bouteilles
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Diminuer la quantité"
          onClick={() => onChange(Math.max(1, quantity - 1))}
          disabled={quantity <= 1}
          className="h-8 w-8 p-0"
        >
          <span className="text-sm font-bold">−</span>
        </Button>
        <span className="w-6 text-center text-sm font-bold text-foreground">
          {quantity}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Augmenter la quantité"
          onClick={() => onChange(Math.min(maxQuantity, quantity + 1))}
          disabled={quantity >= maxQuantity}
          className="h-8 w-8 p-0"
        >
          <span className="text-sm font-bold">+</span>
        </Button>
      </div>
    </section>
  )
}

function TotalBreakdown({
  breakdown,
  total,
}: {
  breakdown: { label: string; amount: number }[]
  total: number
}) {
  return (
    <section className="space-y-2 rounded-xl border border-green-200 bg-green-50 p-3.5">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">
        Montant à payer au dépôt
      </p>

      <div className="space-y-1 text-xs">
        {breakdown.map((item, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-2 py-1 text-foreground"
          >
            <span className="min-w-0 break-words">{item.label}</span>
            <span className="shrink-0 font-semibold whitespace-nowrap">
              {formatPrice(item.amount)}
            </span>
          </div>
        ))}

        <div className="flex items-center justify-between gap-2 border-t border-green-200/70 pt-2 text-sm font-bold">
          <span className="text-foreground">Total à payer au dépôt</span>
          <span className="shrink-0 text-green-700 whitespace-nowrap">
            {formatPrice(total)}
          </span>
        </div>
      </div>

      <p className="text-[10px] leading-relaxed text-green-700 text-center">
        Le paiement s&apos;effectue directement auprès du vendeur, au dépôt,
        après présentation de votre numéro de réservation GazPoints.
      </p>
    </section>
  )
}

export default function DisponibiliteReservationModal({
  item,
  onClose,
  onConfirmed,
}: {
  item: SearchResultItem
  onClose: () => void
  onConfirmed?: (result: ClientReservationResult) => void
}) {
  const isMobile = useIsMobile()
  const [detail, setDetail] = useState<DisponibiliteApiData | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(Boolean(item.disponibiliteId))
  const [loadError, setLoadError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [reservation, setReservation] = useState<ClientReservationResult | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [selectedServiceKeys, setSelectedServiceKeys] = useState<
    DisponibiliteServiceKey[]
  >([])

  const { data: session } = useSafeSession()

  const currentUserId = session?.user?.id ?? null
  const currentUserRole = session?.user?.role ?? null

  useEffect(() => {
    if (!item.disponibiliteId) return

    const controller = new AbortController()
    let cancelled = false

    async function loadDetail() {
      try {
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
        if (cancelled || controller.signal.aborted) return
        if (payload?.disponibilite && payload?.pointDeVente) {
          setDetail(payload)
          setLoadError(null)
        } else {
          setLoadError("Réponse inattendue du serveur")
        }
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
  }, [item.disponibiliteId, retryCount])

  const view = useMemo(() => buildDisponibiliteView(item, detail), [item, detail])

  const isOwnPoint =
    currentUserRole === "vendor" &&
    currentUserId !== null &&
    currentUserId === view.vendorId

  const maxQuantity = normalizeReservationQuantity(
    MAX_RESERVATION_QUANTITY,
    view.availableQuantity
  )

  // Tarifs réellement enregistrés par le vendeur pour le format affiché.
  const exchangeTarif = view.services.exchangeTarifs.find(
    (t) => t.format === view.format
  )
  const gasSaleTarif = view.services.gasSaleTarifs.find(
    (t) => t.format === view.format
  )
  const gasPrice = view.priceLabel
    ? Number(view.priceLabel.replace(/\D/g, ""))
    : null

  const mainService = getMainService(selectedServiceKeys)
  const hasDelivery = hasDeliverySelected(selectedServiceKeys)
  const deliveryPriceLabel = formatServicePrice("delivery", null)
  const servicePrices: Record<DisponibiliteServiceKey, string> = {
    delivery: deliveryPriceLabel,
    exchange: formatServicePrice("exchange", exchangeTarif?.price ?? null),
    gasSale: formatServicePrice("gasSale", gasSaleTarif?.price ?? null),
  }

  const toggleChoice = useCallback((key: DisponibiliteServiceKey) => {
    setSelectedServiceKeys((current) => toggleDisponibiliteService(current, key))
  }, [])

  // Calcul du total à payer au dépôt, fidèle aux tarifs vendeur et aux frais.
  const servicesTotal = useMemo(() => {
    const effectiveGasPrice = gasPrice && gasPrice > 0 ? gasPrice : null
    const exchangeFee = exchangeTarif?.price ?? null
    const gasSaleFee = gasSaleTarif?.price ?? null
    const deliveryFee = hasDelivery ? DELIVERY_FEE_PER_ORDER : null

    const total = calculateDepotTotal({
      serviceType: mainService ?? "recharge",
      gasPrice: effectiveGasPrice,
      quantity,
      exchangeFee,
      gasSaleFee,
      deliveryFee,
    })

    const breakdown: { label: string; amount: number }[] = []
    const format = view.format ?? ""

    if (mainService === "gasSale") {
      if (gasSaleFee && gasSaleFee > 0) {
        breakdown.push({
          label: `Bouteille complète (${format}) × ${quantity}`,
          amount: gasSaleFee * quantity,
        })
      }
    } else if (mainService === "exchange") {
      if (effectiveGasPrice) {
        breakdown.push({
          label: `Prix du gaz (${format}) × ${quantity}`,
          amount: effectiveGasPrice * quantity,
        })
      }
      if (exchangeFee && exchangeFee > 0) {
        breakdown.push({
          label: `Échange / consigne (${format}) × ${quantity}`,
          amount: exchangeFee * quantity,
        })
      }
    } else if (effectiveGasPrice) {
      breakdown.push({
        label: `Prix du gaz (${format}) × ${quantity}`,
        amount: effectiveGasPrice * quantity,
      })
    }

    breakdown.push({
      label: `Frais de réservation (${RESERVATION_UNIT_AMOUNT.toLocaleString("fr-FR")} FCFA × ${quantity})`,
      amount: RESERVATION_UNIT_AMOUNT * quantity,
    })

    if (hasDelivery) {
      breakdown.push({
        label: "Frais de livraison",
        amount: DELIVERY_FEE_PER_ORDER,
      })
    }

    return { total: total ?? 0, breakdown }
  }, [
    mainService,
    hasDelivery,
    quantity,
    gasPrice,
    exchangeTarif?.price,
    gasSaleTarif?.price,
    view.format,
  ])

  const isReservable = view.isReservable && !isOwnPoint
  const stockExceeded = quantity > (view.availableQuantity ?? 0)
  const effectiveSubmitError = !view.isReservable
    ? "Cette disponibilité n'est plus réservable."
    : submitError

  const handleConfirm = useCallback(async () => {
    if (!session?.user) {
      setSubmitError("Connectez-vous pour réserver cette bouteille.")
      return
    }
    if (!isReservable) {
      setSubmitError("Cette disponibilité n'est plus réservable.")
      return
    }
    if (stockExceeded) {
      setSubmitError(
        `Quantité demandée supérieure au stock disponible (${view.availableQuantity} bouteille${view.availableQuantity ?? 0 > 1 ? "s" : ""}).`
      )
      return
    }
    if (!view.brand || !view.format) {
      setSubmitError("Cette disponibilité ne précise pas la marque et le format.")
      return
    }
    if (servicesTotal.total <= 0) {
      setSubmitError("Le montant de la réservation ne peut pas être calculé.")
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
        serviceType: mainService ?? "recharge",
        deliveryRequested: hasDelivery,
      })
      setReservation(result)
      onConfirmed?.(result)
      toast.success("Réservation enregistrée avec succès !")
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "La réservation n'a pas pu être créée"
      )
      toast.error("La réservation n'a pas pu être créée")
    } finally {
      setSubmitting(false)
    }
  }, [
    item.disponibiliteId,
    quantity,
    session?.user,
    view.brand,
    view.format,
    view.availableQuantity,
    isReservable,
    mainService,
    hasDelivery,
    stockExceeded,
    servicesTotal.total,
    onConfirmed,
  ])

  useBodyScrollLock(true)

  const canConfirm =
    isReservable &&
    !stockExceeded &&
    quantity >= 1 &&
    quantity <= maxQuantity &&
    servicesTotal.total > 0 &&
    !!view.brand &&
    !!view.format

  const isConfirmation = reservation !== null

  const reservationFeeLabel = formatPrice(RESERVATION_UNIT_AMOUNT)
  const gasPriceValue = gasPrice && gasPrice > 0 ? gasPrice : null

  const recapSection = (
    <section className="space-y-3">
      <div className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Récapitulatif
        </p>
        <div className="rounded-xl border border-border bg-muted/30 px-3 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">Prix de la réservation</span>
            <span className="font-semibold tabular-nums text-foreground">{reservationFeeLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">Prix du gaz</span>
            <span className="font-semibold tabular-nums text-foreground">
              {gasPriceValue ? formatPrice(gasPriceValue) : "Non renseigné"}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Prix du gaz enregistré par le vendeur pour cette bouteille.
          </p>
        </div>
      </div>

      <QuantitySelector
        quantity={quantity}
        maxQuantity={maxQuantity}
        onChange={setQuantity}
      />
      <TotalBreakdown
        breakdown={servicesTotal.breakdown}
        total={servicesTotal.total}
      />
    </section>
  )

  const servicesSection = (
    <section aria-label="Services additionnels" className="space-y-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Services additionnels (facultatifs)
      </p>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Ajoutez un service uniquement si vous en avez besoin.
      </p>
      <div className="grid gap-2">
        {SERVICE_OPTIONS.map((option) => (
          <ChoiceCard
            key={option.key}
            label={option.label}
            priceLabel={servicePrices[option.key] || undefined}
            Icon={option.Icon}
            isSelected={selectedServiceKeys.includes(option.key)}
            onToggle={() => toggleChoice(option.key)}
          />
        ))}
      </div>
    </section>
  )

  const loadingContent = (
    <div className="flex flex-col items-center justify-center py-8">
      <Loader2 className="size-6 animate-spin text-green-600" aria-hidden />
      <p className="mt-2 text-xs text-muted-foreground">Chargement des détails…</p>
    </div>
  )

  const errorContent = (
    <div className="flex flex-col items-center justify-center rounded-xl border border-destructive/20 bg-destructive/5 p-4">
      <AlertCircle className="size-5 text-destructive" aria-hidden />
      <p className="mt-2 text-xs text-destructive leading-relaxed text-center">
        {loadError ?? "Impossible de charger les détails."}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setLoadError(null)
          setLoadingDetail(true)
          setRetryCount((count) => count + 1)
        }}
        className="mt-3 w-full"
      >
        Réessayer
      </Button>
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
          Valable jusqu&apos;au&nbsp;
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

      <TotalBreakdown
        breakdown={servicesTotal.breakdown}
        total={servicesTotal.total}
      />

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => void copyReservationCode(reservation?.code ?? "")}
          disabled={!reservation?.code}
          className="h-10 gap-2 text-sm font-semibold sm:px-5"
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
          className="h-10 flex-1 gap-2 text-sm font-semibold sm:flex-none sm:px-6"
        >
          Fermer
        </Button>
      </div>
    </div>
  )

  const content = loadingDetail ? (
    loadingContent
  ) : loadError ? (
    errorContent
  ) : (
    <div className="space-y-4">
      <section className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
          <Package className="size-4 shrink-0 text-green-600" aria-hidden />
          <span className="min-w-0 break-words">
            {view.brand ?? "—"} {view.format ?? ""}
          </span>
        </p>
        <p className="text-xs font-semibold text-foreground">
          {view.depotName}
        </p>
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 break-words">{view.localisation}</span>
        </p>
      </section>

      {recapSection}
      {servicesSection}

      {effectiveSubmitError ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{effectiveSubmitError}</span>
        </p>
      ) : null}
    </div>
  )

  const footerContent = (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={onClose}
        disabled={submitting}
        className="h-10 flex-1 text-sm font-semibold"
      >
        Annuler
      </Button>
      <Button
        type="button"
        onClick={() => void handleConfirm()}
        disabled={submitting || !session?.user || !canConfirm}
        className="h-10 flex-[2] gap-2 text-sm font-semibold shadow-sm shadow-green-200/60 transition-all bg-green-600 text-white"
      >
        {submitting ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Préparation…
          </>
        ) : (
          <>
            <Package className="size-4" aria-hidden />
            Confirmer ma réservation
          </>
        )}
      </Button>
    </div>
  )

  return isMobile ? (
    <Sheet open onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent
        side="bottom"
        className="flex flex-col rounded-t-3xl border border-border bg-background p-4 max-h-[92dvh] overscroll-contain"
        showCloseButton={false}
      >
        <div className="flex justify-center mb-2">
          <div className="size-3.5 rounded-full bg-muted" />
        </div>
        <SheetHeader className="pb-2 text-left">
          <SheetTitle className="font-heading text-base font-extrabold tracking-tight text-foreground">
            Réserver du gaz
          </SheetTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Fermer la réservation"
            className="absolute right-3 top-3"
          >
            <X className="size-4" aria-hidden />
            <span className="sr-only">Fermer</span>
          </Button>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto pt-2">
          {isConfirmation ? confirmationContent : content}
        </div>
        {!isConfirmation && (
          <div className="border-t border-border bg-background pt-3">
            {footerContent}
          </div>
        )}
      </SheetContent>
    </Sheet>
  ) : (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className="flex max-w-[480px] max-h-[88dvh] flex-col overflow-hidden rounded-2xl border border-border bg-background p-0 shadow-lg"
        showCloseButton={false}
      >
        <DialogHeader className="shrink-0 px-5 pt-5 pb-3 border-b border-border text-left">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="font-heading text-base font-extrabold tracking-tight text-foreground">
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
          <DialogDescription className="text-xs text-muted-foreground">
            {view.depotName}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {isConfirmation ? confirmationContent : content}
        </div>
        {!isConfirmation && (
          <div className="shrink-0 border-t border-border bg-background px-5 py-3.5">
            {footerContent}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
