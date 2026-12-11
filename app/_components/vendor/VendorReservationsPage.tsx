"use client"

import { useMemo, useRef, useState, type KeyboardEvent, type ClipboardEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Calendar,
  CheckCircle2,
  Package,
  QrCode,
  ScanLine,
  Search,
  Trash2,
  XCircle,
  Eye,
  RotateCcw,
  Clock,
  AlertCircle,
  CheckCircle,
  Loader2,
  Shield,
  RefreshCw,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  VendorEmptyState,
  VendorErrorState,
  VendorPageHeader,
  VendorSectionCard,
  VendorStatusBadge,
} from "@/app/_components/vendor/vendor-ui"
import { requestJson } from "@/lib/client-request"
import { formatDateTime, formatPrice } from "@/lib/gaz"
import type { VendorReservationDto } from "@/lib/vendor-dashboard"
import { isValidReservationCodeLength, RESERVATION_CODE_LENGTH } from "@/lib/reservation-code"
import { cn } from "@/lib/utils"
import { type ReservationServiceType } from "@/lib/reservation-amount"

type ActionError = { message: string; retry: () => void }

// Type pour la réponse brute de l'API /api/reservation/verify (champs de la BDD)
type RawVerifiedReservation = {
  id: string
  userId: string
  clientName: string
  clientPhone: string | null
  vendorId: string
  pointId: string
  brand: string
  format: string
  quantity: number
  reservationCode: string
  amount: number
  amountType: string
  status: string
  reservedAt: string
  expiresAt: string | null
  collectedAt: string | null
  cancelledAt: string | null
  depotAmount: number | null
  pointName: string | null
  // Champs pour depotAmount (noms BDD)
  dispoPrice: number | null
  pointDeliveryFee: number | null
  pointExchangeFee: number | null
  pointGasSaleFee: number | null
  pointVendorId: string
  deliveryMode: string | null
}

// Type mappé pour l'affichage dans le composant
type VerifiedReservation = {
  id: string
  clientName: string
  clientPhone: string | null
  reservationCode: string
  brand: string
  format: string
  quantity: number
  amount: number
  amountType: string
  status: string
  reservedAt: string
  expiresAt: string | null
  isExpired: boolean
  depotAmount: number | null
  pointName: string | null
  pointDistrict: string | null
  collectedAt: string | null
  cancelledAt: string | null
  // Champs pour le détail financier (noms mappés)
  gasPrice: number | null
  exchangeFee: number | null
  gasSaleFee: number | null
  deliveryFee: number | null
  deliveryMode: string | null
  reservationFee: number
}

const STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  en_attente: "En attente de vérification",
  confirmed: "Confirmée",
  collected: "Récupérée",
  terminee: "Terminée",
  cancelled: "Annulée",
  expired: "Expirée",
}

const STATUS_COLORS: Record<string, "default" | "secondary" | "destructive" | "outline" | "ghost" | "link"> = {
  pending: "secondary",
  en_attente: "secondary",
  confirmed: "default",
  collected: "default",
  terminee: "default",
  cancelled: "destructive",
  expired: "destructive",
}

const AMOUNT_LABELS: Record<string, string> = {
  reservation: "Réservation",
  consigne: "Consigne",
  mixed: "Mixte",
}

const RESERVATION_FEE = 500

function formatAmount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—"
  return value.toLocaleString("fr-FR") + " FCFA"
}

function computeFinancialBreakdown(res: VerifiedReservation) {
  const qty = res.quantity ?? 1
  const gasPrice = res.gasPrice ?? 0
  const exchangeFee = res.exchangeFee ?? 0
  const gasSaleFee = res.gasSaleFee ?? 0
  const deliveryFee = res.deliveryFee ?? 0
  const serviceType = (res.amountType === "consigne" && (res.gasSaleFee ?? 0) > 0) ? "gasSale" 
    : ((res.exchangeFee ?? 0) > 0 ? "exchange" : "recharge")
  
  const lines: { label: string; value: string; note?: string }[] = []
  
  if (serviceType === "gasSale") {
    // Cas B: Bouteille complète (gaz + bouteille) - gasSaleFee inclut gaz + bouteille
    lines.push({ 
      label: "Bouteille complète (gaz + bouteille)", 
      value: formatAmount(gasSaleFee * res.quantity),
      note: "Prix bouteille chargée"
    })
  } else if (serviceType === "exchange") {
    // Cas A: Échange - gaz + frais d'échange/consigne
    const effectiveGasPrice = gasPrice > 0 ? gasPrice : 6500 // Prix par défaut
    lines.push({ 
      label: `Prix du gaz × ${qty}`, 
      value: formatAmount(effectiveGasPrice * qty) 
    })
    if (exchangeFee > 0) {
      lines.push({ 
        label: `Frais d'échange/consigne × ${qty}`, 
        value: formatAmount(exchangeFee * qty) 
      })
    }
  } else {
    // Recharge simple
    const effectiveGasPrice = gasPrice > 0 ? gasPrice : 6500 // Prix par défaut
    lines.push({ 
      label: `Prix du gaz × ${qty}`, 
      value: formatAmount(effectiveGasPrice * qty) 
    })
  }
  
  // Frais de réservation (500 FCFA par bouteille)
  lines.push({ 
    label: `Frais de réservation (500 FCFA × ${qty})`, 
    value: formatAmount(500 * qty),
    note: "Forfait plateforme par bouteille"
  })
  
  // Frais de livraison (forfait par commande, pas par bouteille)
  if (deliveryFee > 0) {
    lines.push({ 
      label: "Frais de livraison (forfait)", 
      value: formatAmount(deliveryFee),
      note: "Livraison à domicile"
    })
  }
  
  return lines
}

function getServiceTypeLabel(serviceType: ReservationServiceType): string {
  switch (serviceType) {
    case "gasSale": return "Bouteille complète (achat)"
    case "exchange": return "Échange bouteille"
    case "recharge": return "Recharge gaz"
    default: return "Recharge"
  }
}

function getServiceType(res: VerifiedReservation): ReservationServiceType {
  if (res.amountType === "consigne" && (res.gasSaleFee ?? 0) > 0) return "gasSale"
  if ((res.exchangeFee ?? 0) > 0) return "exchange"
  return "recharge"
}

export function VendorReservationsPage({
  reservations: initialReservations,
  depotName,
}: {
  reservations: VendorReservationDto[]
  depotName: string | null
}) {
  const router = useRouter()
  const verifyFormRef = useRef<HTMLFormElement | null>(null)
  const [items, setItems] = useState<VendorReservationDto[]>(initialReservations)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [dateFilter, setDateFilter] = useState("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [error, setError] = useState<ActionError | null>(null)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [code, setCode] = useState("")
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState<VerifiedReservation | null>(null)
  const [collecting, setCollecting] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailReservation, setDetailReservation] = useState<VerifiedReservation | null>(null)
  const [cancelConfirm, setCancelConfirm] = useState<string | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [verifiedFiltersOpen, setVerifiedFiltersOpen] = useState(false)

  // Synchronisation pendant le rendu après router.refresh()
  const [syncedReservations, setSyncedReservations] = useState(initialReservations)
  if (syncedReservations !== initialReservations) {
    setSyncedReservations(initialReservations)
    setItems(initialReservations)
  }

  // ─── SECTIONS ───
  
  // En attente de vérification : statut "en_attente" ou "pending"
  const pendingVerification = useMemo(() => {
    return items.filter((item) => 
      item.status === "en_attente" || item.status === "pending"
    ).sort((a, b) => new Date(b.reservedAt).getTime() - new Date(a.reservedAt).getTime())
  }, [items])

  // Vérifiées (confirmées, récupérées, terminées)
  const verifiedReservations = useMemo(() => {
    return items.filter((item) => 
      item.status === "confirmed" || 
      item.status === "collected" || 
      item.status === "terminee"
    ).sort((a, b) => new Date(b.reservedAt).getTime() - new Date(a.reservedAt).getTime())
  }, [items])

  // Filtres pour les réservations vérifiées
  const filteredVerified = useMemo(() => {
    let result = [...verifiedReservations]
    
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter((item) => 
        item.reservationCode.toLowerCase().includes(q) ||
        item.clientName.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        item.format.toLowerCase().includes(q) ||
        (item.pointName ?? "").toLowerCase().includes(q)
      )
    }
    
    if (statusFilter !== "all") {
      result = result.filter((item) => item.status === statusFilter)
    }
    
    if (dateFilter !== "all") {
      const now = new Date()
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000)
      
      result = result.filter((item) => {
        const itemDate = new Date(item.reservedAt)
        switch (dateFilter) {
          case "today":
            return itemDate >= today
          case "yesterday":
            return itemDate >= yesterday && itemDate < today
          case "week":
            const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
            return itemDate >= weekAgo
          case "month":
            const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
            return itemDate >= monthAgo
          case "custom":
            if (dateFrom && dateTo) {
              const from = new Date(dateFrom)
              const to = new Date(dateTo)
              to.setHours(23, 59, 59, 999)
              return itemDate >= from && itemDate <= to
            }
            return true
          default:
            return true
        }
      })
    }
    
    return result.sort((a, b) => new Date(b.reservedAt).getTime() - new Date(a.reservedAt).getTime())
  }, [verifiedReservations, search, statusFilter, dateFilter, dateFrom, dateTo])

  const runAction = async (
    action: () => Promise<void>,
    successMessage: string,
    reservationId?: string
  ) => {
    setError(null)
    if (reservationId) {
      setBusyIds((current) => new Set(current).add(reservationId))
    }
    try {
      await action()
      toast.success(successMessage)
      router.refresh()
    } catch (actionError) {
      setError({
        message:
          actionError instanceof Error
            ? actionError.message
            : "Une erreur est survenue. Réessayez.",
        retry: () => void runAction(action, successMessage, reservationId),
      })
    } finally {
      if (reservationId) {
        setBusyIds((current) => {
          const next = new Set(current)
          next.delete(reservationId)
          return next
        })
      }
    }
  }

  const updateStatus = (reservation: VendorReservationDto, action: string) => {
    void runAction(async () => {
      await requestJson("/api/reservation/vendor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reservationId: reservation.id }),
      })
      const nextStatus =
        action === "confirm"
          ? "confirmed"
          : action === "cancel"
          ? "cancelled"
          : action === "terminee"
          ? "terminee"
          : "en_attente"
      setItems((current) =>
        current.map((item) =>
          item.id === reservation.id ? { ...item, status: nextStatus } : item
        )
      )
    }, "Réservation mise à jour", reservation.id)
  }

  const collectByCode = async (reservationCode: string, reservationId?: string) => {
    await runAction(async () => {
      await requestJson("/api/reservation/collect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: reservationCode }),
      })
      if (reservationId) {
        setItems((current) =>
          current.map((item) =>
            item.id === reservationId
              ? {
                  ...item,
                  status: "collected",
                  collectedAt: new Date().toISOString(),
                }
              : item
          )
        )
      }
    }, "Retrait confirmé", reservationId)
  }

  const deleteReservation = (reservationId: string) => {
    void runAction(async () => {
      await requestJson(`/api/reservation/${reservationId}`, {
        method: "DELETE",
      })
    }, "Réservation supprimée", reservationId)
  }

  const handleVerify = (event: React.FormEvent) => {
    event.preventDefault()
    const normalized = code.trim().toUpperCase()
    if (!isValidReservationCodeLength(normalized)) {
      setError({
        message: "Le code doit contenir 12 caractères valides.",
        retry: () => {
          setError(null)
          setVerifyOpen(true)
          verifyFormRef.current?.requestSubmit()
        },
      })
      return
    }
    void (async () => {
      setVerifying(true)
      setError(null)
      try {
        const payload = await requestJson<{ reservation?: RawVerifiedReservation }>(
          "/api/reservation/verify",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: normalized }),
          }
        )
        if (!payload?.reservation) {
          throw new Error("Réservation introuvable")
        }
        // Mapper les champs de l'API (noms BDD) vers les noms attendus par le composant
        const res = payload.reservation
        const mappedReservation: VerifiedReservation = {
          ...res,
          gasPrice: res.dispoPrice ?? null,
          deliveryFee: res.pointDeliveryFee ?? null,
          exchangeFee: res.pointExchangeFee ?? null,
          gasSaleFee: res.pointGasSaleFee ?? null,
          deliveryMode: res.deliveryMode ?? null,
          reservationFee: 500,
          isExpired: res.expiresAt ? new Date(res.expiresAt) < new Date() : false,
          pointDistrict: null,
          depotAmount: res.depotAmount ?? null,
          pointName: res.pointName ?? null,
        }
        setVerified(mappedReservation)
        setCode("")
      } catch (verifyError) {
        setError({
          message:
            verifyError instanceof Error
              ? verifyError.message
              : "Impossible de vérifier ce code.",
          retry: () => {
            setError(null)
            setVerifyOpen(true)
          },
        })
      } finally {
        setVerifying(false)
      }
    })()
  }

  const handleCodeChange = (value: string) => {
    const cleaned = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, RESERVATION_CODE_LENGTH)
    setCode(cleaned)
    setError(null)
  }

  const handleCodePaste = (event: ClipboardEvent) => {
    event.preventDefault()
    const pasted = event.clipboardData
      .getData("text")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, RESERVATION_CODE_LENGTH)
    setCode(pasted)
    setError(null)
  }

  const openDetail = (reservation: VendorReservationDto) => {
    // Mapper les champs du DTO vers le type VerifiedReservation avec des valeurs par défaut
    const mapped: VerifiedReservation = {
      ...reservation,
      gasPrice: null,
      exchangeFee: null,
      gasSaleFee: null,
      deliveryFee: null,
      deliveryMode: null,
      reservationFee: 500,
      pointDistrict: null,
      collectedAt: reservation.collectedAt ?? null,
      cancelledAt: reservation.cancelledAt ?? null,
      isExpired: reservation.expiresAt ? new Date(reservation.expiresAt) < new Date() : false,
    }
    setDetailReservation(mapped)
    setDetailOpen(true)
  }

  const handleCancel = (reservationId: string) => {
    if (cancelConfirm === reservationId) {
      updateStatus({ id: reservationId } as VendorReservationDto, "cancel")
      setCancelConfirm(null)
    } else {
      setCancelConfirm(reservationId)
    }
  }

  const handleDelete = (reservationId: string) => {
    if (deleteConfirm === reservationId) {
      deleteReservation(reservationId)
      setDeleteConfirm(null)
    } else {
      setDeleteConfirm(reservationId)
    }
  }

  const resetVerifiedFilters = () => {
    setSearch("")
    setStatusFilter("all")
    setDateFilter("all")
    setDateFrom("")
    setDateTo("")
  }

  // ─── RENDER ───
  
  return (
    <div className="max-w-4xl mx-auto space-y-6 px-4 sm:px-6 lg:px-8">
      {/* ─── HEADER ─── */}
      <VendorPageHeader
        title="Réservations"
        description={
          depotName
            ? `Gérez les réservations de ${depotName}`
            : "Vérifiez les codes, suivez les réservations en attente et consultez l'historique."
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            render={<Link prefetch={false} href="/dashboard/vendeur">Retour</Link>}
          />
        }
      />

      {error && <VendorErrorState message={error.message} onRetry={error.retry} />}

      {/* ════════════════════════════════════════════════════════════════
          SECTION 1 — VÉRIFICATION D'UNE RÉSERVATION (Carte principale, centrée)
          ═══════════════════════════════════════════════════════════════ */}
      <div className="flex justify-center">
        <VendorSectionCard
          title={
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ScanLine className="size-5" aria-hidden />
              </div>
              <span className="text-lg font-semibold">Vérifier une réservation</span>
            </div>
          }
          description="Saisissez le code communiqué par votre client pour vérifier sa réservation."
          className="w-full max-w-md mx-auto border-primary/30 bg-primary/5 ring-1 ring-primary/20 shadow-lg"
        >
            {/* Élément décoratif noir sans icône */}
            <div className="flex items-center justify-center gap-3 p-4 bg-black/5 rounded-xl border border-black/10">
              <div className="text-left">
                <p className="font-medium text-sm text-foreground">Vérification de réservation</p>
                <p className="text-xs text-muted-foreground">Saisissez le code à 12 caractères commençant par GP</p>
              </div>
            </div>

            <form ref={verifyFormRef} onSubmit={handleVerify} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="reservation-code" className="text-sm font-medium">
                  Code de réservation
                </Label>
                <div className="relative">
                  {code.length === 0 && (
                    <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-primary/50 text-3xl font-bold pointer-events-none transition-opacity duration-200" aria-hidden="true">
                      GPXXXXXXXXXX
                    </span>
                  )}
                  <Input
                    id="reservation-code"
                    type="text"
                    value={code}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    onPaste={handleCodePaste}
                    maxLength={RESERVATION_CODE_LENGTH}
                    className="h-12 text-2xl text-center font-mono tracking-wider uppercase"
                    inputMode="text"
                    autoComplete="off"
                    required
                    disabled={verifying}
                    aria-label="Code de réservation (12 caractères, commence par GP)"
                  />
                </div>
              </div>
              <Button
                type="submit"
                size="lg"
                disabled={verifying || code.length < RESERVATION_CODE_LENGTH}
                className="w-full h-12 text-lg"
              >
                {verifying ? (
                  <>
                    <Loader2 className="size-4 animate-spin mr-2" />
                    Vérification en cours…
                  </>
                ) : (
                  <>
                    <ScanLine className="size-4 mr-2" />
                    Vérifier le code
                  </>
                )}
              </Button>

            {/* Résultat de vérification — Affiché dans la même carte */}
            {verified && (
              <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-4 animate-in slide-in-from-top-2 duration-200">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono font-semibold text-lg text-foreground">
                    {verified.reservationCode}
                  </p>
                  <VendorStatusBadge
                    status={verified.status}
                    label={STATUS_LABELS[verified.status] ?? verified.status}
                    variant={STATUS_COLORS[verified.status] || "default"}
                  />
                </div>

                {/* Infos client & produit */}
                <div className="grid gap-3 sm:grid-cols-2 text-sm">
                  <div>
                    <p className="text-muted-foreground">Client</p>
                    <p className="font-medium text-foreground">{verified.clientName}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Téléphone</p>
                    <p className="font-medium text-foreground">{verified.clientPhone ?? "Non renseigné"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Produit</p>
                    <p className="font-medium text-foreground">{verified.brand} · {verified.format}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Quantité</p>
                    <p className="font-medium text-foreground">{verified.quantity} bouteille{verified.quantity > 1 ? "s" : ""}</p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-muted-foreground">Point de vente</p>
                    <p className="font-medium text-foreground">{verified.pointName ?? "Non renseigné"}</p>
                  </div>
                </div>

                {/* Détail financier complet */}
                <div className="rounded-xl border border-border bg-muted/30 p-4 pt-2">
                  <p className="text-sm font-medium text-foreground mb-3 flex items-center gap-2">
                    <Shield className="size-4 text-primary" />
                    Détail du montant à payer au dépôt
                  </p>
                  
                  <div className="space-y-2">
                    {(() => {
                      const lines = computeFinancialBreakdown(verified)
                      return lines.map((line, i) => (
                        <div key={i} className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg bg-muted/50 border border-border/50">
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <span className="text-sm text-muted-foreground">{line.label}</span>
                            {line.note && (
                              <span className="text-xs text-muted-foreground/70 whitespace-nowrap">({line.note})</span>
                            )}
                          </div>
                          <span className="font-semibold text-foreground text-sm whitespace-nowrap">{line.value}</span>
                        </div>
                      ))
                    })()}
                    
                    <div className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg bg-primary/10 border border-primary/20">
                      <span className="text-sm font-medium text-primary">Total à payer au dépôt</span>
                      <span className="font-bold text-lg text-primary">{formatAmount(verified.depotAmount ?? verified.amount)}</span>
                    </div>
                  </div>

                  {/* Indicateur de type de service */}
                  <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="px-2 py-1 rounded bg-primary/10 text-primary font-medium">
                      {getServiceTypeLabel(getServiceType(verified))}
                    </span>
                    {verified.amountType && (
                      <span className="px-2 py-1 rounded bg-muted border border-border">
                        Type: {AMOUNT_LABELS[verified.amountType] ?? verified.amountType}
                      </span>
                    )}
                    {verified.deliveryMode && (
                      <span className="px-2 py-1 rounded bg-muted border border-border">
                        {verified.deliveryMode === "delivery" ? "🚚 Livraison" : "🏪 Retrait sur place"}
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions après vérification : Retirer / Terminer */}
                {verified.status === "confirmed" && !verified.isExpired && (
                  <div className="flex gap-2 pt-2 border-t border-border">
                    <Button
                      size="lg"
                      disabled={collecting}
                      onClick={() => {
                        setCollecting(true)
                        void collectByCode(verified.reservationCode, verified.id).finally(() =>
                          setCollecting(false)
                        )
                      }}
                      className="flex-1 h-12"
                    >
                      <Package className="size-4 mr-2" aria-hidden />
                      {collecting ? "Confirmation…" : "Retirer (Confirmer le retrait)"}
                    </Button>
                    {verified.status === "confirmed" && (
                      <Button
                        size="lg"
                        variant="secondary"
                        disabled={collecting}
                        onClick={() => {
                          updateStatus({ id: verified.id } as VendorReservationDto, "terminee")
                          setVerified(null)
                          setCode("")
                          setVerifyOpen(false)
                        }}
                        className="flex-1 h-12"
                      >
                        <CheckCircle className="size-4 mr-2" aria-hidden />
                        Terminer
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive animate-in shake-x">
                <AlertCircle className="size-4 shrink-0" />
                <span>{error.message}</span>
              </div>
            )}
          </form>
          </VendorSectionCard>
        </div>

          {/* ═════════════════════════════════════════════════════════════════
              SECTION 2 — RÉSERVATIONS EN ATTENTE DE VÉRIFICATION
              ═══════════════════════════════════════════════════════════════ */}
          <VendorSectionCard
            title={
              <div className="flex items-center gap-2">
                <div className="flex size-8 items-center justify-center rounded-lg bg-warning/10 text-warning">
                  <Clock className="size-4" aria-hidden />
                </div>
                <span>Réservations en attente de vérification</span>
                {pendingVerification.length > 0 && (
                  <Badge variant="secondary" className="text-xs">
                    {pendingVerification.length}
                  </Badge>
                )}
              </div>
            }
            description={pendingVerification.length === 0 
              ? "Aucune réservation en attente de vérification pour le moment."
              : `${pendingVerification.length} réservation${pendingVerification.length > 1 ? "s" : ""} attendent d'être vérifiées.`}
          >
            {pendingVerification.length === 0 ? (
              <VendorEmptyState
                icon={Clock}
                title="Aucune réservation en attente"
                description="Les réservations non vérifiées apparaîtront ici. Utilisez la carte de vérification ci-dessus pour traiter un code."
              />
            ) : (
              <div className="space-y-2">
                {pendingVerification.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/30 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                        <Clock className="size-5" aria-hidden />
                      </div>
                      <div className="min-w-0">
                        <p className="font-mono font-semibold text-foreground truncate">
                          {item.reservationCode}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {item.clientName} · {item.brand} {item.format} · {item.pointName ?? "Dépôt"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline" className="text-xs">
                        <Clock className="size-2.5 mr-1" aria-hidden />
                        En attente
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCode(item.reservationCode)
                          setVerifyOpen(true)
                        }}
                      >
                        <ScanLine className="size-3.5 mr-1" aria-hidden />
                        Vérifier
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </VendorSectionCard>

          {/* ════════════════════════════════════════════════════════════════
              SECTION 3 — RÉSERVATIONS VÉRIFIÉES (avec filtres intégrés)
              ════════════════════════════════════════════════════════════════ */}
          <VendorSectionCard
            title={
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-success/10 text-success">
                    <CheckCircle2 className="size-4" aria-hidden />
                  </div>
                  <span>Réservations vérifiées</span>
                </div>
                {filteredVerified.length > 0 && (
                  <Badge variant="secondary" className="text-xs">
                    {filteredVerified.length}
                  </Badge>
                )}
              </div>
            }
            description={filteredVerified.length === 0
              ? "Aucune réservation vérifiée pour le moment."
              : `${filteredVerified.length} réservation${filteredVerified.length > 1 ? "s" : ""} déjà vérifiée${filteredVerified.length > 1 ? "s" : ""}.`}
          >
            {/* Filtres intégrés */}
            <div className="mb-4 p-4 rounded-xl border border-border bg-muted/30">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {/* Recherche par code */}
                <div className="relative lg:col-span-2">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Code de réservation…"
                    className="pl-9 h-10"
                    aria-label="Rechercher par code de réservation"
                  />
                </div>
                
                {/* Filtre date */}
                <div>
                  <Select value={dateFilter} onValueChange={(v) => setDateFilter(v ?? "all")}>
                    <SelectTrigger className="w-full h-10" aria-label="Filtrer par date">
                      <SelectValue placeholder="Période" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Toutes les dates</SelectItem>
                      <SelectItem value="today">Aujourd'hui</SelectItem>
                      <SelectItem value="yesterday">Hier</SelectItem>
                      <SelectItem value="week">7 derniers jours</SelectItem>
                      <SelectItem value="month">30 derniers jours</SelectItem>
                      <SelectItem value="custom">Période personnalisée</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {/* Dates personnalisées */}
                {dateFilter === "custom" && (
                  <div className="grid gap-2 sm:grid-cols-2 lg:col-span-2">
                    <Input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      placeholder="Date début"
                      className="h-10"
                      aria-label="Date de début"
                    />
                    <Input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      placeholder="Date fin"
                      className="h-10"
                      aria-label="Date de fin"
                    />
                  </div>
                )}
                
                {/* Filtre statut */}
                <div>
                  <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? "all")}>
                    <SelectTrigger className="w-full h-10" aria-label="Filtrer par statut">
                      <SelectValue placeholder="Statut" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tous les statuts</SelectItem>
                      {Object.entries(STATUS_LABELS)
                        .filter(([k]) => ["confirmed", "collected", "terminee"].includes(k))
                        .map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                
                {/* Bouton réinitialiser */}
                {(search || statusFilter !== "all" || dateFilter !== "all") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetVerifiedFilters}
                    className="h-10 self-end"
                  >
                    <RotateCcw className="size-3.5 mr-1" />
                    Réinitialiser
                  </Button>
                )}
              </div>
            </div>

            {filteredVerified.length === 0 ? (
              <VendorEmptyState
                icon={CheckCircle2}
                title="Aucune réservation vérifiée"
                description="Les réservations confirmées, récupérées ou terminées apparaîtront ici après vérification."
              />
            ) : (
              <div className="space-y-2">
                {filteredVerified.map((item) => (
                  <div
                    key={item.id}
                    className="group flex items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/30 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className={cn(
                        "flex size-10 items-center justify-center rounded-lg shrink-0",
                        item.status === "collected" && "bg-success/10 text-success",
                        item.status === "terminee" && "bg-success/10 text-success",
                        item.status === "confirmed" && "bg-primary/10 text-primary"
                      )}>
                        {item.status === "collected" || item.status === "terminee" ? (
                          <CheckCircle2 className="size-5" aria-hidden />
                        ) : (
                          <Package className="size-5" aria-hidden />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-mono font-semibold text-foreground truncate">
                          {item.reservationCode}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {item.clientName} · {item.brand} {item.format} · {item.quantity} btl · {item.pointName ?? "Dépôt"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <VendorStatusBadge
                        status={item.status}
                        label={STATUS_LABELS[item.status] ?? item.status}
                        variant={STATUS_COLORS[item.status] || "default"}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openDetail({
                          ...item,
                          pointName: item.pointName ?? null,
                        })}
                      >
                        <Eye className="size-3.5 mr-1" aria-hidden />
                        Détails
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </VendorSectionCard>

          {/* ════════════════════════════════════════════════════════════════
              MODALE DÉTAIL RÉSERVATION — Format ticket (identique à la vérification)
              ═════════════════════════════════════════════════════════════ */}
          <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
            <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
              {detailReservation && (
                <div className="space-y-4 p-4">
                  {/* En-tête ticket : Code + Statut */}
                  <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border bg-muted/30">
                    <p className="font-mono font-semibold text-xl text-foreground">
                      {detailReservation.reservationCode}
                    </p>
                    <VendorStatusBadge
                      status={detailReservation.status}
                      label={STATUS_LABELS[detailReservation.status] ?? detailReservation.status}
                      variant={STATUS_COLORS[detailReservation.status] || "default"}
                    />
                  </div>

                  {/* Infos client & produit — style ticket simple */}
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                      <span className="text-muted-foreground">Client</span>
                      <span className="font-medium text-foreground text-right">{detailReservation.clientName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                      <span className="text-muted-foreground">Téléphone</span>
                      <span className="font-medium text-foreground text-right">{detailReservation.clientPhone ?? "Non renseigné"}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                      <span className="text-muted-foreground">Point de vente</span>
                      <span className="font-medium text-foreground text-right">{detailReservation.pointName ?? "Non renseigné"}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                      <span className="text-muted-foreground">Marque</span>
                      <span className="font-medium text-foreground text-right">{detailReservation.brand}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                      <span className="text-muted-foreground">Format</span>
                      <span className="font-medium text-foreground text-right">{detailReservation.format}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                      <span className="text-muted-foreground">Quantité</span>
                      <span className="font-medium text-foreground text-right">{detailReservation.quantity} bouteille{detailReservation.quantity > 1 ? "s" : ""}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                      <span className="text-muted-foreground">Date de réservation</span>
                      <span className="font-medium text-foreground text-right">{formatDateTime(detailReservation.reservedAt)}</span>
                    </div>
                    {detailReservation.collectedAt && (
                      <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                        <span className="text-muted-foreground">Date de retrait</span>
                        <span className="font-medium text-foreground text-right">{formatDateTime(detailReservation.collectedAt)}</span>
                      </div>
                    )}
                    {detailReservation.cancelledAt && (
                      <div className="flex items_center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                        <span className="text-muted-foreground">Date d'annulation</span>
                        <span className="font-medium text-foreground text-right">{formatDateTime(detailReservation.cancelledAt)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30 bg-primary/5">
                      <span className="text-muted-foreground">Montant total au dépôt</span>
                      <span className="font-bold text-lg text-primary">{formatAmount(detailReservation.depotAmount ?? detailReservation.amount)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
                      <span className="text-muted-foreground">Statut</span>
                      <span className="font-medium text-foreground text-right capitalize">{STATUS_LABELS[detailReservation.status] ?? detailReservation.status}</span>
                    </div>
                  </div>

                  {/* Indicateur de type de service (si données dispo) */}
                  {(detailReservation.gasPrice !== null || detailReservation.exchangeFee !== null || detailReservation.gasSaleFee !== null || detailReservation.deliveryFee !== null) && (
                    <div className="pt-2 border-t border-border/50">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="px-2 py-1 rounded bg-primary/10 text-primary font-medium">
                          {getServiceTypeLabel(getServiceType(detailReservation))}
                        </span>
                        {detailReservation.amountType && (
                          <span className="px-2 py-1 rounded bg-muted border border-border">
                            Type: {AMOUNT_LABELS[detailReservation.amountType] ?? detailReservation.amountType}
                          </span>
                        )}
                        {detailReservation.deliveryMode && (
                          <span className="px-2 py-1 rounded bg-muted border border-border">
                            {detailReservation.deliveryMode === "delivery" ? "🚚 Livraison" : "🏪 Retrait sur place"}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Footer avec bouton fermer */}
                  <div className="pt-4 border-t border-border/50">
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => setDetailOpen(false)}
                    >
                      <XCircle className="size-4 mr-2" aria-hidden />
                      Fermer
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>
  )
}