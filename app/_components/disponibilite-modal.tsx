"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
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
  availabilityBadgeClass,
  formatPrice,
} from "@/lib/gaz"
import { useSafeSession } from "@/lib/auth-session"
import { createClientReservation } from "@/lib/client-reservation"
import type { ClientReservationResult } from "@/lib/client-reservation"
import type { AvailabilityStatus } from "@/db/schema"
import {
  MAX_RESERVATION_QUANTITY,
  normalizeReservationQuantity,
  type DisponibiliteOverlayStep,
} from "@/lib/disponibilite-overlay"
import {
  buildDisponibiliteView,
  listDisponibiliteServices,
  phoneHref,
  type DisponibiliteApiData,
  type DisponibiliteServiceKey,
} from "@/lib/disponibilite-view"
import type { SearchResultItem } from "@/lib/search-service"
import { calculateReservationAmount, calculateDepotTotal, RESERVATION_UNIT_AMOUNT, RESERVATION_FEE_FLAT, type DepotAmountType } from "@/lib/reservation-amount"
import { copyReservationCode } from "@/lib/reservation-clipboard"
import { cn } from "@/lib/utils"

type DisponibiliteModalProps = {
  item: SearchResultItem
  step: DisponibiliteOverlayStep
  quantity: number
  onStepChange: (step: DisponibiliteOverlayStep) => void
  onQuantityChange: (quantity: number) => void
  onClose: () => void
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <div className="text-sm font-medium text-foreground">{children}</div>
    </div>
  )
}

function ServiceBadge({
  icon: Icon,
  label,
  detail,
}: {
  icon: typeof Package
  label: string
  detail?: string | null
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white shadow-sm">
      <Icon className="size-4 shrink-0" aria-hidden />
      {label}
      {detail ? <span className="text-green-100">· {detail}</span> : null}
    </span>
  )
}

const SERVICE_ICONS: Record<DisponibiliteServiceKey, typeof Package> = {
  delivery: Truck,
  exchange: RotateCcw,
  gasSale: Package,
}

/**
 * Fenêtre superposée unique pour les détails d'une disponibilité et sa
 * réservation. Les deux formulaires se remplacent sans démonter le dialogue :
 * l'état saisi (quantité) et la disponibilité sélectionnée sont conservés.
 */
export default function DisponibiliteModal({
  item,
  step,
  quantity,
  onStepChange,
  onQuantityChange,
  onClose,
}: DisponibiliteModalProps) {
  const { data: session, isPending: sessionPending } = useSafeSession()
  const [detail, setDetail] = useState<DisponibiliteApiData | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [reservation, setReservation] = useState<ClientReservationResult | null>(null)
  const [selectedServiceKeys, setSelectedServiceKeys] = useState<DisponibiliteServiceKey[]>([])
  const [clientHasBottle, setClientHasBottle] = useState<"yes" | "no" | "wrong_brand" | null>(null)
  const [codeCopied, setCodeCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  const view = useMemo(() => buildDisponibiliteView(item, detail), [item, detail])
  const availableServices = useMemo(() => listDisponibiliteServices(view), [view])

  // Déterminer quels services sont disponibles selon la situation du client
  const availableExchange = availableServices.some((s) => s.key === "exchange")
  const availableGasSale = availableServices.some((s) => s.key === "gasSale")
  const availableDelivery = availableServices.some((s) => s.key === "delivery")

  // Service principal sélectionné (exchange OU gasSale, pas les deux)
  const mainService = selectedServiceKeys.find((k) => k === "exchange" || k === "gasSale") ?? null
  const hasDelivery = selectedServiceKeys.includes("delivery")

  const handleMainServiceChange = (serviceKey: "exchange" | "gasSale" | null) => {
    setSelectedServiceKeys((current) => {
      const filtered = current.filter((k) => k !== "exchange" && k !== "gasSale")
      if (serviceKey) return [...filtered, serviceKey]
      return filtered
    })
  }

  const handleDeliveryToggle = () => {
    setSelectedServiceKeys((current) =>
      current.includes("delivery")
        ? current.filter((k) => k !== "delivery")
        : [...current, "delivery"]
    )
  }

  // Réinitialiser la sélection de service quand la situation change
  useEffect(() => {
    setSelectedServiceKeys((current) => current.filter((k) => k === "delivery"))
  }, [clientHasBottle])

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

  const callableHref = phoneHref(view.phone)
  const maxQuantity = normalizeReservationQuantity(
    MAX_RESERVATION_QUANTITY,
    view.availableQuantity
  )
  const reservationAmount = calculateReservationAmount(quantity) ?? RESERVATION_UNIT_AMOUNT

  // Prix des services additionnels (payés au dépôt)
  const deliveryFee = view.services.deliveryFeeLabel ? parseInt(view.services.deliveryFeeLabel.replace(/\D/g, "")) : 0
  const exchangeFee = view.services.exchangeFeeLabel ? parseInt(view.services.exchangeFeeLabel.replace(/\D/g, "")) : 0
  const gasSaleFee = view.services.gasSaleFeeLabel ? parseInt(view.services.gasSaleFeeLabel.replace(/\D/g, "")) : 0
  const gasPrice = view.priceLabel ? parseInt(view.priceLabel.replace(/\D/g, "")) : 0

  // Calcul du total à payer au dépôt selon les services sélectionnés
  // Utilise la fonction centralisée calculateDepotTotal
  const servicesTotal = useMemo(() => {
    // Déterminer le type de montant selon le service principal
    const amountType: DepotAmountType = mainService === "gasSale" 
      ? "gasSale" 
      : mainService === "exchange" 
        ? "exchange" 
        : "reservation"

    // Déterminer quel frais d'échange/vente s'applique selon le service principal
    const applicableExchangeFee = mainService === "exchange" ? exchangeFee : 0
    const applicableGasSaleFee = mainService === "gasSale" ? gasSaleFee : 0
    const applicableDeliveryFee = hasDelivery ? deliveryFee : 0

    const depotTotal = calculateDepotTotal({
      amountType,
      gasPrice: gasPrice > 0 ? gasPrice : null,
      quantity,
      exchangeFee: applicableExchangeFee > 0 ? applicableExchangeFee : null,
      gasSaleFee: applicableGasSaleFee > 0 ? applicableGasSaleFee : null,
      deliveryFee: applicableDeliveryFee > 0 ? applicableDeliveryFee : null,
    })

    // Construire le breakdown pour l'affichage
    const breakdown: { label: string; amount: number }[] = []
    
    // Composante commerciale selon le type de service
    switch (amountType) {
      case "gasSale":
        // Achat de bouteille complète : le prix de la bouteille complète (consigne + gaz)
        // défini par le vendeur via gasSaleFee. NE PAS afficher gasPrice.
        if (gasSaleFee > 0) {
          breakdown.push({ 
            label: `Bouteille complète (${view.format ?? ""}) × ${quantity}`, 
            amount: gasSaleFee * quantity 
          })
        }
        break
        
      case "exchange":
        // Échange : prix du gaz sur la disponibilité + frais d'échange
        if (gasPrice > 0) {
          breakdown.push({ 
            label: `Gaz (${view.format ?? ""}) × ${quantity}`, 
            amount: gasPrice * quantity 
          })
        }
        if (exchangeFee > 0) {
          breakdown.push({ label: `Frais d'échange × ${quantity}`, amount: exchangeFee * quantity })
        }
        break
        
      case "reservation":
      default:
        // Recharge / achat de gaz : prix du gaz sur la disponibilité
        if (gasPrice > 0) {
          breakdown.push({ 
            label: `Recharge gaz (${view.format ?? ""}) × ${quantity}`, 
            amount: gasPrice * quantity 
          })
        }
        break
    }
    
    // Frais de réservation (500 FCFA forfaitaire) - TOUJOURS affiché
    breakdown.push({ 
      label: `Frais de réservation (${RESERVATION_FEE_FLAT.toLocaleString("fr-FR")} FCFA)`, 
      amount: RESERVATION_FEE_FLAT 
    })
    
    // Livraison (PAR BOUTEILLE) - s'applique à tous les types
    if (hasDelivery && deliveryFee > 0) {
      breakdown.push({ label: `Livraison à domicile × ${quantity}`, amount: deliveryFee * quantity })
    }

    return { 
      total: depotTotal ?? 0, 
      breakdown 
    }
  }, [mainService, hasDelivery, quantity, gasPrice, exchangeFee, gasSaleFee, deliveryFee, view.format])

  const clientName = session?.user?.name?.trim() || "Non renseigné"
  const clientEmail = session?.user?.email?.trim() || "Non renseigné"
  const clientPhone = session?.user?.phoneNumber?.trim() || "Non renseigné"

  const handleConfirm = useCallback(async () => {
    if (!session?.user) {
      setSubmitError("Connectez-vous pour réserver cette bouteille.")
      return
    }
    if (!view.isReservable) {
      setSubmitError("Cette disponibilité n'est plus réservable.")
      return
    }
    // Validation: quantité valide et montant total au dépôt > 0
    if (quantity < 1 || quantity > maxQuantity || servicesTotal.total <= 0) {
      setSubmitError(`Choisissez une quantité entre 1 et ${maxQuantity}.`)
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    setCodeCopied(false)
    setCopyError(null)
    try {
      const result = await createClientReservation({
        disponibiliteId: item.disponibiliteId,
        brand: view.brand,
        format: view.format,
        quantity,
        amountType: "reservation",
      })
      setReservation(result)
      onStepChange("confirmation")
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
    onStepChange,
    quantity,
    session?.user,
    view.brand,
    view.format,
    view.isReservable,
    servicesTotal.total,
  ])

  const handleCopyCode = async () => {
    if (!reservation?.code) return
    const copied = await copyReservationCode(reservation.code)
    if (copied) {
      setCodeCopied(true)
      setCopyError(null)
    } else {
      setCopyError("La copie n'a pas pu être effectuée. Sélectionnez le code manuellement.")
    }
  }

  const mapsDestination = [view.depotName, view.localisation]
    .filter(Boolean)
    .join(", ")
  const mapsHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapsDestination)}`

  const title =
    step === "details"
      ? "Détails de la disponibilité"
      : step === "reservation"
        ? "Réserver cette bouteille"
        : "Réservation enregistrée"

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex h-[calc(100dvh-1rem)] max-h-none w-[calc(100%-1rem)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-popover p-0 text-popover-foreground shadow-2xl sm:h-auto sm:max-h-[min(88dvh,44rem)] sm:w-full sm:max-w-xl md:max-w-xl"
      >
        <DialogHeader className="shrink-0 space-y-1 border-b border-border bg-muted/30 px-5 py-4 pr-14 text-left">
          <DialogTitle className="font-heading text-lg font-extrabold tracking-tight">
            {title}
          </DialogTitle>
          <DialogDescription className="truncate text-xs">
            {view.depotName}
          </DialogDescription>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="absolute right-3 top-3 h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
            Fermer
          </Button>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {step === "details" && (
            <div className="space-y-5">
              <section className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn(
                      "whitespace-nowrap",
                      availabilityBadgeClass[view.status as AvailabilityStatus]
                    )}
                  >
                    {view.statusLabel}
                  </Badge>
                  {view.availableQuantity != null && (
                    <span className="text-xs text-muted-foreground">
                      {view.availableQuantity} bouteille
                      {view.availableQuantity > 1 ? "s" : ""} disponible
                      {view.availableQuantity > 1 ? "s" : ""}
                    </span>
                  )}
                </div>
                <p className="flex items-start gap-1.5 text-sm text-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  {view.localisation || "Localisation non renseignée"}
                </p>
                {view.distanceKm != null && (
                  <p className="pl-5.5 text-xs text-muted-foreground">
                    À {view.distanceKm} km de votre position
                  </p>
                )}
              </section>

              <section className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-muted/20 p-4">
                <DetailRow label="Marque">{view.brand ?? "—"}</DetailRow>
                <DetailRow label="Grammage">
                  {view.format ?? view.weightKg ?? "—"}
                </DetailRow>
                <DetailRow label="Prix renseigné">
                  {view.priceLabel ?? "Non renseigné"}
                </DetailRow>
                <DetailRow label="Quantité">
                  {view.availableQuantity == null
                    ? "Non renseignée"
                    : `${view.availableQuantity} bouteille${view.availableQuantity > 1 ? "s" : ""}`}
                </DetailRow>
                <DetailRow label="Expiration">
                  {view.expiresAtLabel ?? "Non renseignée"}
                </DetailRow>
                <DetailRow label="Mise à jour">
                  {view.updatedAtLabel ?? "Non renseignée"}
                </DetailRow>
              </section>

              <section className="space-y-2 rounded-xl bg-green-50 p-4 border border-green-100">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">
                  Services disponibles à ce point de vente
                </p>
                {availableServices.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {availableServices.map((service) => (
                      <ServiceBadge
                        key={service.key}
                        icon={SERVICE_ICONS[service.key]}
                        label={service.label}
                        detail={service.detail}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-green-700">
                    Aucun service complémentaire activé par ce dépôt.
                  </p>
                )}
              </section>

              <section className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Coordonnées disponibles
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {callableHref ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9 gap-1.5 text-xs"
                        nativeButton={false}
                        render={
                          <a href={callableHref}>
                            <Phone className="size-3.5 text-primary" aria-hidden />
                            Appeler le dépôt
                          </a>
                        }
                      />
                      <span className="break-all text-xs text-foreground">
                        {view.phone}
                      </span>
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
              </section>

              {view.conditions.length > 0 && (
                <section className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Prix et conditions renseignés par le vendeur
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

              {loadingDetail && (
                <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  Actualisation des détails…
                </p>
              )}
              {loadError && (
                <p className="flex items-start gap-2 text-xs text-warning" role="status">
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {loadError} — informations affichées à partir du résultat de recherche.
                </p>
              )}

              {view.isReservable ? null : (
                <p className="text-xs text-muted-foreground">
                  Cette disponibilité n&apos;est plus réservable.
                </p>
              )}
            </div>
          )}

          {step === "reservation" && (
            <div className="space-y-5">
              <section className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Package className="size-4 text-primary" aria-hidden />
                  {view.brand ?? "Bouteille"} {view.format ?? ""}
                </p>
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {view.depotName} — {view.localisation}
                </p>
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <span className="text-xs text-muted-foreground">Quantité</span>
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-8"
                      disabled={quantity <= 1}
                      aria-label="Diminuer la quantité"
                      onClick={() => onQuantityChange(quantity - 1)}
                    >
                      −
                    </Button>
                    <span className="min-w-6 text-center text-sm font-semibold" aria-live="polite">
                      {quantity}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-8"
                      disabled={quantity >= maxQuantity}
                      aria-label="Augmenter la quantité"
                      onClick={() => onQuantityChange(quantity + 1)}
                    >
                      +
                    </Button>
                  </div>
                </div>
                {view.priceLabel && (
                  <div className="mt-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-primary">Prix de la bouteille au dépôt</span>
                      <span className="text-lg font-bold text-primary">{view.priceLabel}</span>
                    </div>
                    <p className="text-[10px] text-primary/70 mt-1">
                      Payé directement au vendeur lors du retrait
                    </p>
                  </div>
                )}
              </section>

              {availableServices.length > 0 && (
                <section className="space-y-4 rounded-xl bg-green-50 p-4 border border-green-100">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-green-800">
                    Services disponibles à ce point de vente
                  </p>

                  {/* 1. Livraison - toujours disponible si le point la propose */}
                  {availableDelivery && (
                    <label className="flex items-center gap-3 rounded-lg bg-white border border-green-200 px-3 py-3 shadow-sm hover:bg-green-50 transition-colors cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasDelivery}
                        onChange={handleDeliveryToggle}
                        className="size-4 shrink-0 accent-green-600"
                      />
                      <Truck className="size-5 shrink-0 text-green-600" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <p className="font-medium text-green-900">Livraison à domicile</p>
                          {view.services.deliveryFeeLabel && (
                            <span className="text-sm font-semibold text-green-700 whitespace-nowrap ml-2">
                              {view.services.deliveryFeeLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-green-700">Le dépôt vous livre la bouteille chez vous</p>
                      </div>
                    </label>
                  )}

                  {/* 2. Choix de la situation du client (détermine Exchange vs Gas Sale) */}
                  {(availableExchange || availableGasSale) && (
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-green-800">
                        Pour choisir entre Échange et Vente bouteille, précisez votre situation :
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className={cn(
                          "flex items-center gap-2 rounded-lg border-2 px-3 py-2.5 text-sm cursor-pointer transition-colors",
                          clientHasBottle === "yes"
                            ? "border-green-500 bg-green-50"
                            : "border-green-200 hover:bg-green-50"
                        )}>
                          <input
                            type="radio"
                            name="client-bottle-situation"
                            checked={clientHasBottle === "yes"}
                            onChange={() => setClientHasBottle("yes")}
                            className="size-4 accent-green-600"
                          />
                          <span className="font-medium text-green-900">J'ai déjà une bouteille</span>
                        </label>
                        <label className={cn(
                          "flex items-center gap-2 rounded-lg border-2 px-3 py-2.5 text-sm cursor-pointer transition-colors",
                          clientHasBottle === "wrong_brand"
                            ? "border-green-500 bg-green-50"
                            : "border-green-200 hover:bg-green-50"
                        )}>
                          <input
                            type="radio"
                            name="client-bottle-situation"
                            checked={clientHasBottle === "wrong_brand"}
                            onChange={() => setClientHasBottle("wrong_brand")}
                            className="size-4 accent-green-600"
                          />
                          <span className="font-medium text-green-900">J'ai une bouteille mais pas la bonne marque</span>
                        </label>
                        <label className={cn(
                          "flex items-center gap-2 rounded-lg border-2 px-3 py-2.5 text-sm cursor-pointer transition-colors",
                          clientHasBottle === "no"
                            ? "border-green-500 bg-green-50"
                            : "border-green-200 hover:bg-green-50"
                        )}>
                          <input
                            type="radio"
                            name="client-bottle-situation"
                            checked={clientHasBottle === "no"}
                            onChange={() => setClientHasBottle("no")}
                            className="size-4 accent-green-600"
                          />
                          <span className="font-medium text-green-900">Je n'ai pas de bouteille</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* 3. Service principal selon la situation */}
                  {(availableExchange || availableGasSale) && clientHasBottle && (
                    <div className="space-y-2">
                      {clientHasBottle === "wrong_brand" && availableExchange && (
                        <label className="flex items-center gap-3 rounded-lg bg-white border-2 border-green-500 px-3 py-3 shadow-sm cursor-pointer">
                          <input
                            type="radio"
                            name="main-service"
                            checked={mainService === "exchange"}
                            onChange={() => handleMainServiceChange("exchange")}
                            className="size-4 accent-green-600"
                          />
                          <RotateCcw className="size-5 shrink-0 text-green-600" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <p className="font-medium text-green-900">Échange de bouteille</p>
                              {view.services.exchangeFeeLabel && (
                                <span className="text-sm font-semibold text-green-700 whitespace-nowrap ml-2">
                                  Frais : {view.services.exchangeFeeLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-green-700">
                              Échangez votre bouteille vide contre la marque disponible ici
                            </p>
                          </div>
                        </label>
                      )}

                      {clientHasBottle === "no" && availableGasSale && (
                        <label className="flex items-center gap-3 rounded-lg bg-white border-2 border-green-500 px-3 py-3 shadow-sm cursor-pointer">
                          <input
                            type="radio"
                            name="main-service"
                            checked={mainService === "gasSale"}
                            onChange={() => handleMainServiceChange("gasSale")}
                            className="size-4 accent-green-600"
                          />
                          <Package className="size-5 shrink-0 text-green-600" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <p className="font-medium text-green-900">Vente bouteille de gaz chargée</p>
                              {view.services.gasSaleFeeLabel && (
                                <span className="text-sm font-semibold text-green-700 whitespace-nowrap ml-2">
                                  Frais : {view.services.gasSaleFeeLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-green-700">
                              Achetez une bouteille pleine (consigne + gaz) au dépôt
                            </p>
                          </div>
                        </label>
                      )}

                      {(clientHasBottle === "yes" || clientHasBottle === "wrong_brand") && !availableExchange && (
                        <p className="text-xs text-green-700 italic">
                          L'échange n'est pas disponible à ce dépôt.
                        </p>
                      )}

                      {clientHasBottle === "no" && !availableGasSale && (
                        <p className="text-xs text-green-700 italic">
                          La vente de bouteille chargée n'est pas disponible à ce dépôt.
                        </p>
                      )}
                    </div>
                  )}

                  <p className="text-[11px] text-green-700">
                    {mainService
                      ? `Service principal : ${mainService === "exchange" ? "Échange" : "Vente bouteille"} ${hasDelivery ? "+ Livraison" : ""}`
                      : hasDelivery
                      ? "Service : Livraison uniquement"
                      : "Sélectionnez votre situation pour voir les services disponibles"}
                    Le prix est discuté ou payé au dépôt.
                  </p>
                </section>
              )}

              <section className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Informations du client
                </p>
                <div className="grid gap-2 rounded-xl border border-border p-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground">Nom</p>
                    <p className="font-medium text-foreground">{clientName}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Adresse e-mail</p>
                    <p className="break-all font-medium text-foreground">{clientEmail}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Téléphone</p>
                    <p className="font-medium text-foreground">{clientPhone}</p>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Ces informations proviennent de votre compte GazPoints et sont
                  transmises au vendeur avec la réservation. Vous pouvez les modifier
                  depuis votre profil.
                </p>
              </section>

              <section className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-4">
                {/* Résumé détaillé des prix */}
                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                    Détail des montants à payer au dépôt
                  </p>
                  
                  {servicesTotal.breakdown.length > 0 ? (
                    <div className="space-y-1.5 text-sm">
                      {servicesTotal.breakdown.map((item, index) => (
                        <div key={index} className="flex items-center justify-between gap-2 py-1.5 px-2 rounded bg-white/50 border border-primary/10">
                          <span className="text-foreground truncate">{item.label}</span>
                          <span className="font-medium text-foreground whitespace-nowrap ml-2">
                            {formatPrice(item.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      Les prix seront confirmés auprès du dépôt
                    </p>
                  )}

                  <div className="flex items-center justify-between border-t border-primary/20 pt-2 text-base font-semibold">
                    <span className="text-foreground">Total à payer au dépôt</span>
                    <span className="text-primary">
                      {formatPrice(servicesTotal.total)}
                    </span>
                  </div>
                </div>

                <p className="text-[10px] leading-relaxed text-muted-foreground text-center">
                  Le paiement au dépôt s&apos;effectue directement auprès du vendeur après 
                  présentation de votre numéro de réservation GazPoints. 
                  Les frais de réservation (500 FCFA forfaitaire) sont inclus dans le total ci-dessus.
                </p>
              </section>

              {submitError && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {submitError}
                </p>
              )}
            </div>
          )}

          {step === "confirmation" && reservation && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-4">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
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

              <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Numéro de réservation
                </p>
                <p className="mt-2 select-all font-mono text-xl font-bold tracking-widest text-foreground">
                  {reservation.code}
                </p>
                {copyError ? (
                  <p className="mt-2 text-[11px] text-destructive" role="alert">
                    {copyError}
                  </p>
                ) : codeCopied ? (
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-success">
                    <Check className="size-3.5" aria-hidden />
                    Code copié
                  </p>
                ) : null}
                <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                  <Clock3 className="size-3.5" aria-hidden />
                  Valable jusqu&apos;au{" "}
                  {reservation.expiresAt
                    ? new Date(reservation.expiresAt).toLocaleString("fr-FR")
                    : "—"}
                </p>
              </div>

              <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                <p>
                  <span className="font-semibold text-foreground">Point de vente : </span>
                  {reservation.pointName}
                </p>
                <p>
                  <span className="font-semibold text-foreground">Bouteille : </span>
                  {reservation.brand} {reservation.format}
                </p>
                <p>
                  <span className="font-semibold text-foreground">Quantité : </span>
                  {reservation.quantity}
                </p>
                <p>
                  <span className="font-semibold text-foreground">
                    Montant à régler au dépôt :{" "}
                  </span>
                  {formatPrice(reservation.depotAmount)}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-5 py-3">
          {step === "details" ? (
            <>
              <Button type="button" variant="ghost" onClick={onClose} className="text-xs">
                Fermer
              </Button>
              {view.isReservable ? (
                <Button
                  type="button"
                  onClick={() => onStepChange("reservation")}
                  className="h-11 flex-1 gap-2 text-sm font-semibold sm:flex-none sm:px-6"
                >
                  <Package className="size-4" aria-hidden />
                  Réserver cette bouteille
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Cette disponibilité n&apos;est plus réservable.
                </p>
              )}
            </>
          ) : null}

          {step === "reservation" ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => onStepChange("details")}
                disabled={submitting}
                className="text-xs"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                Retour aux détails
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={submitting || sessionPending || !session?.user}
                className="h-11 flex-1 gap-2 text-sm font-semibold sm:flex-none sm:px-6"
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
          ) : null}

          {step === "confirmation" ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleCopyCode()}
                disabled={!reservation?.code}
                className="h-11 gap-2 text-sm font-semibold sm:px-5"
              >
                {codeCopied ? (
                  <Check className="size-4" aria-hidden />
                ) : (
                  <Copy className="size-4" aria-hidden />
                )}
                {codeCopied ? "Code copié" : "Copier le code"}
              </Button>
              <Button
                type="button"
                onClick={onClose}
                className="h-11 flex-1 gap-2 text-sm font-semibold sm:flex-none sm:px-6"
              >
                Fermer
              </Button>
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
