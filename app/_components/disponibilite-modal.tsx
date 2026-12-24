"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Info,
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
import { authClient } from "@/lib/auth-client"
import { createClientReservation } from "@/lib/client-reservation"
import type { ClientReservationResult } from "@/lib/client-reservation"
import type { AvailabilityStatus } from "@/db/schema"
import type { DisponibiliteOverlayStep } from "@/lib/disponibilite-overlay"
import {
  buildDisponibiliteView,
  listDisponibiliteServices,
  phoneHref,
  type DisponibiliteItem,
  type DisponibiliteServiceKey,
} from "@/lib/disponibilite-view"
import { copyReservationCode } from "@/lib/reservation-clipboard"
import { cn } from "@/lib/utils"

/** Montant de réservation appliqué par /api/reservation/create (FCFA). */
const RESERVATION_AMOUNT = 1000

type DisponibiliteModalProps = {
  item: DisponibiliteItem
  step: DisponibiliteOverlayStep
  onStepChange: (step: DisponibiliteOverlayStep) => void
  onClose: () => void
  /** Appelé lorsqu'un visiteur non connecté tente de réserver. */
  onRequireAuth?: () => void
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
 * Fenêtre superposée historique pour les détails d'une disponibilité et sa
 * réservation. Les deux formulaires se remplacent sans démonter le dialogue,
 * et le composant est remonté avec une clé par disponibilité sélectionnée.
 */
export default function DisponibiliteModal({
  item,
  step,
  onStepChange,
  onClose,
  onRequireAuth,
}: DisponibiliteModalProps) {
  const { data: session, isPending: sessionPending } = authClient.useSession()
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [reservation, setReservation] = useState<ClientReservationResult | null>(null)
  const [codeCopied, setCodeCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  const view = useMemo(() => buildDisponibiliteView(item), [item])
  const availableServices = useMemo(() => listDisponibiliteServices(view), [view])

  const currentUserId = session?.user?.id ?? null
  const currentUserRole = (session?.user as { role?: string | null } | undefined)?.role ?? null
  const isOwnPoint =
    currentUserRole === "vendor" &&
    currentUserId !== null &&
    currentUserId === view.vendorId

  const handleConfirm = useCallback(async () => {
    if (!session?.user) {
      setSubmitError("Connectez-vous pour réserver cette bouteille.")
      onRequireAuth?.()
      return
    }
    if (!view.isReservable) {
      setSubmitError("Cette disponibilité n'est plus réservable.")
      return
    }
    if (isOwnPoint) {
      setSubmitError("Vous ne pouvez pas réserver une bouteille depuis votre propre point de vente.")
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
        amountType: "reservation",
      })
      setReservation(result)
      onStepChange("confirmation")
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "La réservation n'a pas pu être créée. Réessayez."
      )
    } finally {
      setSubmitting(false)
    }
  }, [
    isOwnPoint,
    item.disponibiliteId,
    onRequireAuth,
    onStepChange,
    session?.user,
    view.brand,
    view.format,
    view.isReservable,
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

  const callableHref = phoneHref(view.phone)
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

  const clientName = session?.user?.name?.trim() || "Non renseigné"
  const clientEmail = session?.user?.email?.trim() || "Non renseigné"
  const clientPhone =
    (session?.user as { phoneNumber?: string | null } | undefined)?.phoneNumber?.trim() ||
    "Non renseigné"

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex h-[calc(100dvh-1rem)] max-h-[min(88dvh,44rem)] w-[calc(100%-1rem)] max-w-full sm:h-auto sm:max-h-[min(88dvh,44rem)] sm:w-full sm:max-w-xl md:max-w-xl"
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
                </div>
                <p className="flex items-start gap-1.5 text-sm text-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  {view.localisation || "Localisation non renseignée"}
                </p>
              </section>

              <section className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-muted/20 p-4">
                <DetailRow label="Marque">{view.brand ?? "Non renseignée"}</DetailRow>
                <DetailRow label="Format">{view.format ?? "Non renseigné"}</DetailRow>
                <DetailRow label="Prix renseigné">
                  {view.priceLabel ?? "Non renseigné"}
                </DetailRow>
                <DetailRow label="Expiration">
                  {view.expiresAtLabel ?? "Non renseignée"}
                </DetailRow>
                <DetailRow label="Mise à jour">
                  {view.updatedAtLabel ?? "Non renseignée"}
                </DetailRow>
                <DetailRow label="Signalé par">
                  {view.reportedByName ?? "Non renseigné"}
                </DetailRow>
              </section>

              <section className="space-y-3 rounded-xl bg-green-50 p-4 border border-green-100">
                <h4 className="text-sm font-semibold text-green-900 flex items-center gap-2">
                  <Package className="size-4" aria-hidden />
                  Services disponibles à ce point de vente
                </h4>
                {availableServices.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {availableServices.map((service) => {
                      const tarifPourFormat = service.tarifs?.find(
                        (t) => t.format === view.format
                      )
                      return (
                        <ServiceBadge
                          key={service.key}
                          icon={SERVICE_ICONS[service.key]}
                          label={service.label}
                          detail={
                            tarifPourFormat
                              ? formatPrice(tarifPourFormat.price)
                              : service.detail
                          }
                        />
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-green-700">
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

              {!view.isReservable && (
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
                  {view.depotName} — {view.localisation || "Localisation non renseignée"}
                </p>
                {view.priceLabel && (
                  <div className="mt-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-primary">
                        Prix de la bouteille au dépôt
                      </span>
                      <span className="text-lg font-bold text-primary">
                        {view.priceLabel}
                      </span>
                    </div>
                    <p className="text-[10px] text-primary/70 mt-1">
                      Payé directement au vendeur lors du retrait
                    </p>
                  </div>
                )}
              </section>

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
                  transmises au vendeur avec la réservation.
                </p>
              </section>

              <section className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-4">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-foreground">
                    Frais de réservation
                  </span>
                  <span className="font-bold text-primary">
                    {formatPrice(RESERVATION_AMOUNT)}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground text-center">
                  Ce montant ne couvre pas le prix du gaz, réglé directement au dépôt
                  après présentation de votre code de réservation GazPoints. La
                  réservation expire dans 24 heures et peut être annulée avant retrait.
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
                  {reservation.pointName || view.depotName}
                </p>
                <p>
                  <span className="font-semibold text-foreground">Bouteille : </span>
                  {(reservation.brand || view.brand) ?? "—"}{" "}
                  {(reservation.format || view.format) ?? ""}
                </p>
                <p>
                  <span className="font-semibold text-foreground">Montant réservé : </span>
                  {formatPrice(reservation.amount)}
                </p>
                <p>
                  <span className="font-semibold text-foreground">Dépôt : </span>
                  {reservation.pointDistrict || view.localisation}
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
                isOwnPoint ? (
                  <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-4 py-2 text-sm text-muted-foreground">
                    <Info className="size-4" aria-hidden />
                    <span>
                      Vous ne pouvez pas réserver une bouteille depuis votre
                      propre point de vente.
                    </span>
                  </div>
                ) : (
                  <Button
                    type="button"
                    onClick={() =>
                      session?.user
                        ? onStepChange("reservation")
                        : onRequireAuth?.()
                    }
                    className="h-11 flex-1 gap-2 text-sm font-semibold sm:flex-none sm:px-6"
                  >
                    <Package className="size-4" aria-hidden />
                    Réserver cette bouteille
                  </Button>
                )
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
                onClick={() => {
                  setSubmitError(null)
                  onStepChange("details")
                }}
                disabled={submitting}
                className="text-xs"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                Retour aux détails
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={submitting || sessionPending}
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
