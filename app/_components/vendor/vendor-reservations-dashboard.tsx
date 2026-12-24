"use client"

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Calendar,
  CheckCircle,
  CheckCircle2,
  Package,
  QrCode,
  ScanLine,
  Search,
  Trash2,
  XCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Check,
  Copy,
  Eye,
  RotateCcw,
  Shield,
  Clock,
  Phone,
  MapPin,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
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
import { isValidReservationCodeLength } from "@/lib/reservation-code"
import { cn } from "@/lib/utils"
import { VendorPagination } from "./vendor-pagination"

type ActionError = { message: string; retry: () => void }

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
  collectedAt: string | null
  isExpired: boolean
  depotAmount: number | null
  pointName: string
  pointDistrict: string
  pointAddress: string
  reservationFee: number | null
  deliveryFee: number | null
  gasPrice: number | null
  exchangeFee: number | null
  gasSaleFee: number | null
  deliveryMode: "pickup" | "delivery" | null
  cancellationDeadline: string | null
}

const STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  en_attente: "En attente",
  confirmed: "Confirmée",
  collected: "Récupérée",
  terminee: "Terminée",
  cancelled: "Annulée",
  expired: "Expirée",
}

const AMOUNT_LABELS: Record<string, string> = {
  reservation: "Réservation",
  consigne: "Consigne",
  mixed: "Mixte",
}

type VerificationStep = "input" | "loading" | "result"

type VerificationState = {
  step: VerificationStep
  code: string
  loading: boolean
  error: string | null
  result: VerifiedReservation | null
  collecting: boolean
  completing: boolean
  deleting: boolean
}

export type ReservationSection = "unverified" | "verified"

/** Composant de carte de détail pour la modale de vérification */
function VerificationResultCard({
  reservation,
  collecting,
  completing,
  deleting,
  error,
  onCollect,
  onComplete,
  onDelete,
  onNewVerification,
  onClose,
}: {
  reservation: VerifiedReservation
  collecting: boolean
  completing: boolean
  deleting: boolean
  error: string | null
  onCollect: () => void
  onComplete: () => void
  onDelete: () => void
  onNewVerification: () => void
  onClose: () => void
}) {
  const STATUS_CONFIG: Record<
    string,
    { label: string; icon: React.ReactNode; color: string; bg: string; border: string }
  > = {
    confirmed: {
      label: "Confirmée",
      icon: <Calendar className="size-3.5" />,
      color: "text-success",
      bg: "bg-success/5",
      border: "border-success/20",
    },
    collected: {
      label: "Récupérée",
      icon: <CheckCircle2 className="size-3.5" />,
      color: "text-secondary-foreground",
      bg: "bg-secondary",
      border: "border-secondary",
    },
    terminee: {
      label: "Terminée",
      icon: <CheckCircle2 className="size-3.5" />,
      color: "text-secondary-foreground",
      bg: "bg-secondary",
      border: "border-secondary",
    },
    cancelled: {
      label: "Annulée",
      icon: <XCircle className="size-3.5" />,
      color: "text-destructive",
      bg: "bg-destructive/5",
      border: "border-destructive/20",
    },
    expired: {
      label: "Expirée",
      icon: <AlertCircle className="size-3.5" />,
      color: "text-destructive",
      bg: "bg-destructive/5",
      border: "border-destructive/20",
    },
    pending: {
      label: "En attente",
      icon: <Clock className="size-3.5" />,
      color: "text-amber-700",
      bg: "bg-amber-500/10",
      border: "border-amber-500/20",
    },
    en_attente: {
      label: "En attente",
      icon: <Clock className="size-3.5" />,
      color: "text-amber-700",
      bg: "bg-amber-500/10",
      border: "border-amber-500/20",
    },
  }

  const config = STATUS_CONFIG[reservation.status] ?? STATUS_CONFIG.confirmed
  const isExpired = reservation.isExpired
  const canCollect = reservation.status === "confirmed" && !isExpired
  const canComplete =
    (reservation.status === "confirmed" || reservation.status === "collected") &&
    !isExpired
  const isFinal =
    reservation.status === "terminee" ||
    reservation.status === "cancelled" ||
    reservation.status === "expired"

  return (
    <div className="space-y-4 animate-in slide-in-from-top-2 duration-300">
      <div
        className={cn(
          "rounded-lg border p-4 flex items-start justify-between gap-4",
          config.bg,
          config.border
        )}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className={cn("font-mono text-xl font-bold tracking-wider", config.color)}>
            {reservation.reservationCode}
          </span>
          <Badge variant="outline" className={cn("border", config.border)}>
            {config.icon}
            <span className="ml-1">{config.label}</span>
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigator.clipboard.writeText(reservation.reservationCode)}
          className="h-8 w-8 shrink-0"
          aria-label="Copier le code"
        >
          <Copy className="size-4" />
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
          <span className="text-muted-foreground">Client</span>
          <span className="font-medium text-foreground">{reservation.clientName}</span>
        </div>
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
          <span className="text-muted-foreground">Téléphone</span>
          <span className="font-medium text-foreground">
            {reservation.clientPhone ?? "Non renseigné"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
          <span className="text-muted-foreground">Marque</span>
          <span className="font-medium text-foreground">{reservation.brand}</span>
        </div>
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
          <span className="text-muted-foreground">Format</span>
          <span className="font-medium text-foreground">{reservation.format}</span>
        </div>
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
          <span className="text-muted-foreground">Quantité</span>
          <span className="font-medium text-foreground">
            {reservation.quantity} bouteille{reservation.quantity > 1 ? "s" : ""}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
          <span className="text-muted-foreground">Point de vente</span>
          <span className="font-medium text-foreground">
            {reservation.pointName ?? "Non renseigné"}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-muted/30">
          <span className="text-muted-foreground">Date de réservation</span>
          <span className="font-medium text-foreground">
            {formatDateTime(reservation.reservedAt)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg border border-border bg-primary/5">
          <span className="text-muted-foreground">Montant total au dépôt</span>
          <span className="font-bold text-lg text-primary">
            {formatPrice(reservation.depotAmount ?? reservation.amount)}
          </span>
        </div>
      </div>

      {(reservation.gasPrice !== null ||
        reservation.exchangeFee !== null ||
        reservation.gasSaleFee !== null ||
        reservation.deliveryFee !== null) && (
        <div className="pt-2 border-t border-border/50">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="px-2 py-1 rounded bg-primary/10 text-primary font-medium">
              {getServiceTypeLabel(getServiceType(reservation))}
            </span>
            {reservation.amountType && (
              <span className="px-2 py-1 rounded bg-muted border border-border">
                Type: {AMOUNT_LABELS[reservation.amountType] ?? reservation.amountType}
              </span>
            )}
            {reservation.deliveryMode && (
              <span className="px-2 py-1 rounded bg-muted border border-border">
                {reservation.deliveryMode === "delivery" ? "🚚 Livraison" : "🏪 Retrait sur place"}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="pt-4 border-t border-border/50">
        <Button variant="outline" className="w-full" onClick={onClose}>
          <XCircle className="size-4 mr-2" aria-hidden />
          Fermer
        </Button>
      </div>
    </div>
  )
}

/** Fonctions utilitaires pour le formatage des types de service */
function getServiceType(res: VerifiedReservation): "gasSale" | "exchange" | "recharge" {
  if (res.amountType === "consigne" && (res.gasSaleFee ?? 0) > 0) return "gasSale"
  if ((res.exchangeFee ?? 0) > 0) return "exchange"
  return "recharge"
}

function getServiceTypeLabel(serviceType: "gasSale" | "exchange" | "recharge"): string {
  switch (serviceType) {
    case "gasSale":
      return "Bouteille complète (achat)"
    case "exchange":
      return "Échange bouteille"
    case "recharge":
      return "Recharge gaz"
    default:
      return "Recharge"
  }
}

/** Composant principal du dashboard des réservations vendeur */
export function VendorReservationsDashboard({
  depotName,
}: {
  depotName: string | null
}) {
  const router = useRouter()
  const verifyFormRef = useRef<HTMLFormElement | null>(null)

  // Données des réservations
  const [items, setItems] = useState<VerifiedReservation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<ActionError | null>(null)

  // Filtres et recherche
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")

  // Pagination par section
  const [unverifiedPage, setUnverifiedPage] = useState(1)
  const [verifiedPage, setVerifiedPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [unverifiedTotal, setUnverifiedTotal] = useState(0)
  const [verifiedTotal, setVerifiedTotal] = useState(0)
  const [unverifiedTotalPages, setUnverifiedTotalPages] = useState(0)
  const [verifiedTotalPages, setVerifiedTotalPages] = useState(0)

  // Sélection pour suppression en lot
  const [unverifiedSelectedIds, setUnverifiedSelectedIds] = useState<Set<string>>(new Set())
  const [verifiedSelectedIds, setVerifiedSelectedIds] = useState<Set<string>>(new Set())
  const [unverifiedSelectAll, setUnverifiedSelectAll] = useState(false)
  const [verifiedSelectAll, setVerifiedSelectAll] = useState(false)

  // Modale de suppression
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; code: string } | null>(null)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState<{
    section: ReservationSection
    count: number
  } | null>(null)

  // Modale de vérification par code
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [verifyState, setVerifyState] = useState<VerificationState>({
    step: "input",
    code: "",
    loading: false,
    error: null,
    result: null,
    collecting: false,
    completing: false,
    deleting: false,
  })
  const [verifyCode, setVerifyCode] = useState("")

  // AbortController pour annuler les requêtes obsolètes
  const abortControllerRef = useRef<AbortController | null>(null)

  // ── Chargement des données ──────────────────────────────────────────

  const fetchReservations = useCallback(
    async (section: ReservationSection, page: number, size: number) => {
      const params = new URLSearchParams()
      params.set("section", section)
      params.set("page", String(page))
      params.set("pageSize", String(size))
      if (search.trim()) params.set("search", search.trim())
      if (statusFilter !== "all" && section === "verified")
        params.set("status", statusFilter)

      const controller = new AbortController()
      abortControllerRef.current = controller

      const data = await requestJson<{
        reservations: VerifiedReservation[]
        pagination: {
          total: number
          page: number
          pageSize: number
          totalPages: number
        }
      }>(`/api/reservation/vendor-paginated?${params.toString()}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      })

      if (controller.signal.aborted) {
        throw new Error("Requête annulée")
      }

      return data
    },
    [search, statusFilter]
  )

  const loadReservations = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    try {
      const [unverifiedData, verifiedData] = await Promise.all([
        fetchReservations("unverified", 1, pageSize),
        fetchReservations("verified", 1, pageSize),
      ])

      setItems([...unverifiedData.reservations, ...verifiedData.reservations])
      setUnverifiedTotal(unverifiedData.pagination.total)
      setUnverifiedTotalPages(unverifiedData.pagination.totalPages)
      setVerifiedTotal(verifiedData.pagination.total)
      setVerifiedTotalPages(verifiedData.pagination.totalPages)

      setUnverifiedPage(1)
      setVerifiedPage(1)
    } catch (err) {
      if (abortControllerRef.current?.signal.aborted) return

      setError({
        message:
          err instanceof Error ? err.message : "Erreur lors du chargement des réservations",
        retry: () => loadReservations(),
      })
    } finally {
      setLoading(false)
    }
  }, [fetchReservations, pageSize])

  // Chargement initial et rechargement quand la taille de page change
  useEffect(() => {
    loadReservations()
  }, [loadReservations])

  // Recharger une section quand sa page change
  const loadUnverifiedPage = useCallback(async () => {
    setLoading(true)
    setError(null)
    if (abortControllerRef.current) abortControllerRef.current.abort()

    try {
      const data = await fetchReservations("unverified", unverifiedPage, pageSize)
      setItems((prev) => {
        const verified = prev.filter(
          (r) => r.status !== "pending" && r.status !== "en_attente"
        )
        return [...data.reservations, ...verified]
      })
      setUnverifiedTotal(data.pagination.total)
      setUnverifiedTotalPages(data.pagination.totalPages)
    } catch (err) {
      if (abortControllerRef.current?.signal.aborted) return
      setError({
        message: err instanceof Error ? err.message : "Erreur lors du chargement",
        retry: loadUnverifiedPage,
      })
    } finally {
      setLoading(false)
    }
  }, [fetchReservations, unverifiedPage, pageSize])

  const loadVerifiedPage = useCallback(async () => {
    setLoading(true)
    setError(null)
    if (abortControllerRef.current) abortControllerRef.current.abort()

    try {
      const data = await fetchReservations("verified", verifiedPage, pageSize)
      setItems((prev) => {
        const unverified = prev.filter(
          (r) => r.status === "pending" || r.status === "en_attente"
        )
        return [...unverified, ...data.reservations]
      })
      setVerifiedTotal(data.pagination.total)
      setVerifiedTotalPages(data.pagination.totalPages)
    } catch (err) {
      if (abortControllerRef.current?.signal.aborted) return
      setError({
        message: err instanceof Error ? err.message : "Erreur lors du chargement",
        retry: loadVerifiedPage,
      })
    } finally {
      setLoading(false)
    }
  }, [fetchReservations, verifiedPage, pageSize])

  useEffect(() => {
    if (unverifiedPage > 0) loadUnverifiedPage()
  }, [unverifiedPage, loadUnverifiedPage])

  useEffect(() => {
    if (verifiedPage > 0) loadVerifiedPage()
  }, [verifiedPage, loadVerifiedPage])

  // Reset de sélection quand les filtres changent
  useEffect(() => {
    setUnverifiedSelectedIds(new Set())
    setUnverifiedSelectAll(false)
  }, [unverifiedPage, search, statusFilter])

  useEffect(() => {
    setVerifiedSelectedIds(new Set())
    setVerifiedSelectAll(false)
  }, [verifiedPage, search, statusFilter])

  // ── Actions ──────────────────────────────────────────────────────────

  const runAction = useCallback(
    async (
      action: () => Promise<void>,
      successMessage: string,
      _reservationId?: string
    ) => {
      setError(null)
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
          retry: () => void runAction(action, successMessage),
        })
      }
    },
    [router]
  )

  const updateStatus = useCallback(
    (reservation: VerifiedReservation, action: string) => {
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
    },
    [runAction]
  )

  const collectByCode = useCallback(
    async (reservationCode: string, reservationId?: string) => {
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
    },
    [runAction]
  )

  const deleteReservation = useCallback(
    (reservationId: string, reservationCode: string) => {
      setConfirmDelete({ id: reservationId, code: reservationCode })
    },
    []
  )

  const confirmDeleteReservation = useCallback(
    (reservationId: string) => {
      void runAction(async () => {
        await requestJson(`/api/reservation/${reservationId}`, {
          method: "DELETE",
          credentials: "include",
        })
      }, "Réservation supprimée", reservationId)
      setConfirmDelete(null)
    },
    [runAction]
  )

  const handleBulkDelete = useCallback(
    (section: ReservationSection, ids: string[]) => {
      setConfirmBulkDelete({ section, count: ids.length })
    },
    []
  )

  const confirmBulkDeleteAction = useCallback(
    async (section: ReservationSection, ids: string[]) => {
      const uniqueIds = [...new Set(ids)]
      if (uniqueIds.length === 0) return
      try {
        const payload = await requestJson<{
          ok: boolean
          count?: number
          deletedIds?: string[]
        }>("/api/reservation/bulk-delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: uniqueIds, scope: "vendor" }),
        })
        const deletedIds =
          payload.deletedIds && payload.deletedIds.length > 0
            ? payload.deletedIds
            : uniqueIds
        const deletedCount = payload.count ?? deletedIds.length
        setItems((current) =>
          current.filter((item) => !deletedIds.includes(item.id))
        )
        if (section === "unverified") {
          setUnverifiedSelectedIds(new Set())
          setUnverifiedSelectAll(false)
          setUnverifiedTotal((t) => Math.max(0, t - deletedCount))
        } else {
          setVerifiedSelectedIds(new Set())
          setVerifiedSelectAll(false)
          setVerifiedTotal((t) => Math.max(0, t - deletedCount))
        }
        if (deletedCount === 0) {
          toast.info("Ces réservations ont déjà été supprimées")
        } else {
          toast.success(`${deletedCount} réservation(s) supprimée(s)`)
        }
      } catch (bulkError) {
        toast.error(
          bulkError instanceof Error
            ? bulkError.message
            : "Erreur lors de la suppression en masse"
        )
      } finally {
        setConfirmBulkDelete(null)
        router.refresh()
      }
    },
    [router]
  )

  // ── Vérification par code ──────────────────────────────────────────

  const resetVerifyState = useCallback(() => {
    setVerifyState({
      step: "input",
      code: "",
      loading: false,
      error: null,
      result: null,
      collecting: false,
      completing: false,
      deleting: false,
    })
    setVerifyCode("")
  }, [])

  const handleVerify = useCallback(
    async (event: FormEvent) => {
      event.preventDefault()
      const normalized = verifyCode.trim().toUpperCase()
      if (!isValidReservationCodeLength(normalized)) {
        setVerifyState((prev) => ({
          ...prev,
          error: "Le code doit contenir 10 ou 12 caractères valides.",
        }))
        return
      }

      setVerifyState((prev) => ({
        ...prev,
        loading: true,
        error: null,
        code: normalized,
      }))

      try {
        const payload = await requestJson<{ reservation?: VerifiedReservation }>(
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
        setVerifyState((prev) => ({
          ...prev,
          step: "result",
          loading: false,
          result: payload.reservation!,
        }))
      } catch (verifyError) {
        setVerifyState((prev) => ({
          ...prev,
          loading: false,
          error:
            verifyError instanceof Error
              ? verifyError.message
              : "Impossible de vérifier ce code.",
        }))
      }
    },
    [verifyCode]
  )

  const handleCollect = useCallback(async () => {
    if (!verifyState.result) return

    setVerifyState((prev) => ({ ...prev, collecting: true, error: null }))

    try {
      await requestJson("/api/reservation/collect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: verifyState.result.reservationCode }),
      })

      setItems((current) =>
        current.map((item) =>
          item.reservationCode === verifyState.result!.reservationCode
            ? {
                ...item,
                status: "collected",
                collectedAt: new Date().toISOString(),
              }
            : item
        )
      )

      setVerifyState((prev) => ({
        ...prev,
        collecting: false,
        result: prev.result
          ? {
              ...prev.result,
              status: "collected",
              collectedAt: new Date().toISOString(),
            }
          : null,
      }))

      toast.success("Retrait confirmé")
    } catch (collectError) {
      setVerifyState((prev) => ({
        ...prev,
        collecting: false,
        error:
          collectError instanceof Error
            ? collectError.message
            : "Erreur lors de la confirmation du retrait",
      }))
    }
  }, [verifyState.result])

  const handleComplete = useCallback(async () => {
    if (!verifyState.result) return

    setVerifyState((prev) => ({ ...prev, completing: true, error: null }))

    try {
      await requestJson("/api/reservation/vendor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "terminee",
          reservationId: verifyState.result.id,
        }),
      })

      setItems((current) =>
        current.map((item) =>
          item.id === verifyState.result!.id
            ? {
                ...item,
                status: "terminee",
                collectedAt: new Date().toISOString(),
              }
            : item
        )
      )

      setVerifyState((prev) => ({
        ...prev,
        completing: false,
        result: prev.result
          ? {
              ...prev.result,
              status: "terminee",
              collectedAt: new Date().toISOString(),
            }
          : null,
      }))

      toast.success("Réservation marquée comme terminée")
    } catch (completeError) {
      setVerifyState((prev) => ({
        ...prev,
        completing: false,
        error:
          completeError instanceof Error
            ? completeError.message
            : "Erreur lors de la clôture",
      }))
    }
  }, [verifyState.result])

  const handleDeleteVerified = useCallback(async () => {
    if (!verifyState.result) return

    setVerifyState((prev) => ({ ...prev, deleting: true, error: null }))

    try {
      await requestJson(`/api/reservation/${verifyState.result.id}`, {
        method: "DELETE",
        credentials: "include",
      })

      setItems((current) =>
        current.filter((item) => item.id !== verifyState.result!.id)
      )

      resetVerifyState()
      toast.success("Réservation supprimée")
    } catch (deleteError) {
      setVerifyState((prev) => ({
        ...prev,
        deleting: false,
        error:
          deleteError instanceof Error
            ? deleteError.message
            : "Erreur lors de la suppression",
      }))
    }
  }, [verifyState.result, resetVerifyState])

  const canVerify = isValidReservationCodeLength(verifyCode)

  const unverifiedReservations = items.filter(
    (r) => r.status === "pending" || r.status === "en_attente"
  )
  const verifiedReservations = items.filter(
    (r) => r.status !== "pending" && r.status !== "en_attente"
  )

  // Sélections
  const toggleUnverifiedSelection = useCallback((id: string) => {
    setUnverifiedSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleVerifiedSelection = useCallback((id: string) => {
    setVerifiedSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleUnverifiedSelectAll = useCallback(() => {
    if (unverifiedSelectAll) {
      setUnverifiedSelectedIds(new Set())
    } else {
      setUnverifiedSelectedIds(new Set(unverifiedReservations.map((r) => r.id)))
    }
    setUnverifiedSelectAll(!unverifiedSelectAll)
  }, [unverifiedSelectAll, unverifiedReservations])

  const toggleVerifiedSelectAll = useCallback(() => {
    if (verifiedSelectAll) {
      setVerifiedSelectedIds(new Set())
    } else {
      setVerifiedSelectedIds(new Set(verifiedReservations.map((r) => r.id)))
    }
    setVerifiedSelectAll(!verifiedSelectAll)
  }, [verifiedSelectAll, verifiedReservations])

  // ── Rendement ─────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      <VendorPageHeader
        title="Mes réservations"
        description={
          depotName
            ? `Réservations reçues sur ${depotName}`
            : "Consultez et traitez les réservations de votre dépôt."
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              render={<Link prefetch={false} href="/dashboard/vendeur">Retour</Link>}
            />
            <Button size="sm" onClick={() => setVerifyOpen(true)}>
              <ScanLine className="size-4" aria-hidden />
              Vérifier un code
            </Button>
          </>
        }
      />

      {/* État d'erreur global */}
      {error && <VendorErrorState message={error.message} onRetry={error.retry} />}

      {/* État de chargement initial */}
      {loading && items.length === 0 && !error && (
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 className="size-8 text-muted-foreground animate-spin" />
          <p className="mt-2 text-sm text-muted-foreground">
            Chargement des réservations…
          </p>
        </div>
      )}

      {/* SECTION A : Vérification de code */}
      <Card className="w-full max-w-[430px] mx-auto shadow-lg rounded-2xl bg-card border-border">
        <CardContent className="px-6 py-8 sm:px-8 space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-xl font-semibold text-foreground">
              Vérifier une réservation
            </h2>
            <p className="text-sm text-muted-foreground">
              Saisissez le code présenté par le client pour accéder aux détails.
            </p>
          </div>

          <form ref={verifyFormRef} onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="verification-code" className="text-sm font-medium">
                Code de réservation
              </Label>
              <Input
                id="verification-code"
                type="text"
                placeholder="GPxxxxxxxxxx"
                value={verifyCode}
                onChange={(e) => {
                  const cleaned = e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, 12)
                  setVerifyCode(cleaned)
                  setVerifyState((prev) => ({ ...prev, error: null }))
                }}
                maxLength={12}
                autoComplete="off"
                spellCheck={false}
                disabled={verifyState.loading || verifyState.step !== "input"}
                className="min-h-11 sm:min-h-9 text-center font-mono text-base tracking-wider uppercase focus:ring-2 focus:ring-primary/50 focus:border-primary"
                aria-label="Code de réservation (12 caractères alphanumériques)"
              />
            </div>

            {verifyState.error && verifyState.step === "input" && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive animate-pulse"
              >
                <AlertCircle className="size-4 shrink-0" />
                {verifyState.error}
              </div>
            )}

            {verifyState.step === "input" && (
              <Button
                type="submit"
                size="lg"
                className="w-full gap-2"
                disabled={verifyState.loading || verifyCode.length < 12}
              >
                {verifyState.loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Vérification en cours…
                  </>
                ) : (
                  <>
                    <Search className="size-4" />
                    Vérifier la réservation
                  </>
                )}
              </Button>
            )}

            {verifyState.step === "loading" && (
              <div className="flex flex-col items-center gap-3 py-6">
                <Loader2 className="size-8 text-primary animate-spin" />
                <p className="text-muted-foreground">Vérification du code…</p>
              </div>
            )}

            {verifyState.step === "result" && verifyState.result && (
              <VerificationResultCard
                reservation={verifyState.result}
                collecting={verifyState.collecting}
                completing={verifyState.completing}
                deleting={verifyState.deleting}
                error={verifyState.error}
                onCollect={handleCollect}
                onComplete={handleComplete}
                onDelete={handleDeleteVerified}
                onNewVerification={() => {
                  setVerifyState((prev) => ({
                    ...prev,
                    step: "input",
                    result: null,
                    error: null,
                  }))
                  setVerifyCode("")
                }}
                onClose={() => setVerifyOpen(false)}
              />
            )}
          </form>
        </CardContent>
      </Card>

      {/* SECTION B : Réservations reçues (non vérifiées) */}
      <VendorSectionCard
        title="Réservations reçues"
        description={`${unverifiedTotal} en attente de vérification`}
        contentClassName="p-0"
      >
        {(loading && unverifiedReservations.length === 0 && unverifiedTotal === 0) || (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-8 text-muted-foreground animate-spin" />
            <p className="mt-2 text-sm text-muted-foreground">Chargement…</p>
          </div>
        )}
        {!loading &&
          unverifiedReservations.length === 0 &&
          unverifiedTotal === 0 ? (
          <VendorEmptyState
            icon={Calendar}
            title="Aucune réservation en attente"
            description="Les nouvelles réservations de vos clients apparaîtront ici. Elles restent confidentielles jusqu'à vérification."
          />
        ) : (
          <>
            {/* Barre de sélection */}
            {unverifiedSelectedIds.size > 0 && (
              <div className="flex items-center justify-between px-4 py-2 border-b border-border/50 bg-muted/30">
                <span className="text-sm font-medium text-foreground">
                  {unverifiedSelectedIds.size} sélectionnée{unverifiedSelectedIds.size > 1 ? "s" : ""}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handleBulkDelete("unverified", Array.from(unverifiedSelectedIds))
                    }
                    disabled={unverifiedSelectedIds.size === 0}
                  >
                    <Trash2 className="size-3.5 mr-1.5" />
                    Supprimer la sélection
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setUnverifiedSelectedIds(new Set())
                      setUnverifiedSelectAll(false)
                    }}
                  >
                    Désélectionner
                  </Button>
                </div>
              </div>
            )}

            <div className="divide-y divide-border/50">
              {unverifiedReservations.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={unverifiedSelectedIds.has(item.id)}
                      onChange={() => toggleUnverifiedSelection(item.id)}
                      className="size-4 rounded border-border text-primary focus:ring-primary"
                      aria-label={`Sélectionner ${item.reservationCode}`}
                    />
                    <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <Package className="size-5" />
                    </div>
                    <div>
                      <p className="font-mono font-semibold text-foreground">
                        {item.reservationCode}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Reçue le {formatDateTime(item.reservedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/20">
                      Non vérifié
                    </Badge>
                  </div>
                </div>
              ))}
            </div>

            <VendorPagination
              currentPage={unverifiedPage}
              totalPages={unverifiedTotalPages}
              totalItems={unverifiedTotal}
              pageSize={pageSize}
              onPageChange={setUnverifiedPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setUnverifiedPage(1)
              }}
              sectionName="Réservations reçues"
            />
          </>
        )}
      </VendorSectionCard>

      {/* SECTION C : Réservations vérifiées */}
      <VendorSectionCard
        title="Réservations vérifiées"
        description={`${verifiedTotal} résultat${verifiedTotal > 1 ? "s" : ""}`}
        contentClassName="p-0"
      >
        {(loading && verifiedReservations.length === 0 && verifiedTotal === 0) || (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-8 text-muted-foreground animate-spin" />
            <p className="mt-2 text-sm text-muted-foreground">Chargement…</p>
          </div>
        )}
        {!loading &&
          verifiedReservations.length === 0 &&
          verifiedTotal === 0 ? (
          <VendorEmptyState
            icon={CheckCircle2}
            title="Aucune réservation vérifiée"
            description="Les réservations vérifiées apparaîtront ici avec leurs statuts et actions disponibles."
          />
        ) : (
          <>
            {/* Filtres et sélection */}
            <div className="p-3 border-b border-border/70">
              <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                <div className="relative">
                  <Search
                    className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtrer par code, client, marque, dépôt…"
                    className="pl-9"
                    aria-label="Rechercher une réservation"
                  />
                </div>
                <Select
                  value={statusFilter}
                  onValueChange={(value) => setStatusFilter(value ?? "all")}
                >
                  <SelectTrigger className="w-full" aria-label="Filtrer par statut">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tous les statuts</SelectItem>
                    <SelectItem value="confirmed">Confirmées</SelectItem>
                    <SelectItem value="collected">Récupérées</SelectItem>
                    <SelectItem value="terminee">Terminées</SelectItem>
                    <SelectItem value="cancelled">Annulées</SelectItem>
                    <SelectItem value="expired">Expirées</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Barre de sélection */}
            {verifiedSelectedIds.size > 0 && (
              <div className="flex items-center justify-between px-4 py-2 border-b border-border/50 bg-muted/30">
                <span className="text-sm font-medium text-foreground">
                  {verifiedSelectedIds.size} sélectionnée{verifiedSelectedIds.size > 1 ? "s" : ""}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handleBulkDelete("verified", Array.from(verifiedSelectedIds))
                    }
                    disabled={verifiedSelectedIds.size === 0}
                  >
                    <Trash2 className="size-3.5 mr-1.5" />
                    Supprimer la sélection
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setVerifiedSelectedIds(new Set())
                      setVerifiedSelectAll(false)
                    }}
                  >
                    Désélectionner
                  </Button>
                </div>
              </div>
            )}

            <div className="divide-y divide-border/50">
              {verifiedReservations.map((item) => {
                const canConfirm =
                  item.status === "pending" || item.status === "en_attente"
                const canCollect = item.status === "confirmed"
                const canComplete =
                  item.status === "confirmed" || item.status === "collected"
                const canCancel =
                  item.status === "pending" ||
                  item.status === "en_attente" ||
                  item.status === "confirmed"
                const isBusy = false
                const isCollected = item.status === "collected"
                const isTerminee = item.status === "terminee"
                const isCancelled = item.status === "cancelled"
                const isExpired = item.status === "expired"
                const isSelected = verifiedSelectedIds.has(item.id)

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 p-3 rounded-lg border border-border bg-card shadow-sm transition-all hover:shadow-sm",
                      isSelected && "bg-primary/5 ring-2 ring-primary ring-offset-2"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleVerifiedSelection(item.id)}
                        className="size-4 rounded border-border text-primary shrink-0"
                        aria-label={`Sélectionner ${item.reservationCode}`}
                      />
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <Package className="size-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-mono font-semibold text-foreground truncate">
                            {item.reservationCode}
                          </p>
                          <VendorStatusBadge
                            status={item.status}
                            label={STATUS_LABELS[item.status] ?? item.status}
                          />
                        </div>
                        <p className="text-sm text-muted-foreground truncate">
                          {item.clientName}
                          {item.clientPhone ? ` · ${item.clientPhone}` : ""}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                          <span>{item.brand} · {item.format}</span>
                          <span>{item.quantity} bouteille{item.quantity > 1 ? "s" : ""}</span>
                          <span>{item.pointName ?? "Dépôt"}</span>
                          <span>
                            {AMOUNT_LABELS[item.amountType] ?? item.amountType}
                          </span>
                          <span className="tabular-nums font-medium text-foreground">
                            {item.depotAmount != null
                              ? formatPrice(item.depotAmount)
                              : formatPrice(item.amount)}
                          </span>
                          <span>Réservée : {formatDateTime(item.reservedAt)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 sm:ml-4">
                      {canConfirm && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => updateStatus(item, "confirm")}
                        >
                          Confirmer
                        </Button>
                      )}
                      {canCollect && !isCollected && !isTerminee && (
                        <Button
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void collectByCode(item.reservationCode, item.id)}
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden />
                          Retirer
                        </Button>
                      )}
                      {canComplete && !isTerminee && !isCancelled && !isExpired && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => updateStatus(item, "terminee")}
                        >
                          Terminer
                        </Button>
                      )}
                      {canCancel && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() => updateStatus(item, "cancel")}
                        >
                          <XCircle className="size-3.5" aria-hidden />
                          Annuler
                        </Button>
                      )}
                      {!isCancelled && !isExpired && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() => deleteReservation(item.id, item.reservationCode)}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                          Supprimer
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          // TODO: Ouvrir le détail
                        }}
                        className="h-8 w-8"
                        aria-label={`Consulter ${item.reservationCode}`}
                      >
                        <Eye className="size-4" />
                      </Button>
                    </div>
                  </div>
                )}
              )}
            </div>

            <VendorPagination
              currentPage={verifiedPage}
              totalPages={verifiedTotalPages}
              totalItems={verifiedTotal}
              pageSize={pageSize}
              onPageChange={setVerifiedPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setVerifiedPage(1)
              }}
              sectionName="Réservations vérifiées"
            />
          </>
        )}
      </VendorSectionCard>

      {/* MODALE : Vérification par code */}
      <Dialog
        open={verifyOpen}
        onOpenChange={(open) => {
          setVerifyOpen(open)
          if (!open) {
            resetVerifyState()
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="size-5 text-primary" />
              Vérifier une réservation
            </DialogTitle>
            <DialogDescription>
              Saisissez le code de réservation présenté par le client pour accéder aux détails et effectuer les actions nécessaires.
            </DialogDescription>
          </DialogHeader>
          <form ref={verifyFormRef} onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="verification-code-modal" className="text-sm font-medium">
                Code de réservation
              </Label>
              <Input
                id="verification-code-modal"
                type="text"
                placeholder="GPxxxxxxxxxx"
                value={verifyCode}
                onChange={(e) => {
                  const cleaned = e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .slice(0, 12)
                  setVerifyCode(cleaned)
                  setVerifyState((prev) => ({ ...prev, error: null }))
                }}
                maxLength={12}
                autoComplete="off"
                spellCheck={false}
                disabled={verifyState.loading || verifyState.step !== "input"}
                className="min-h-11 sm:min-h-9 text-center font-mono text-base tracking-wider uppercase focus:ring-2 focus:ring-primary/50 focus:border-primary"
                aria-label="Code de réservation (12 caractères alphanumériques)"
              />
              <p className="text-xs text-muted-foreground text-center">
                10 ou 12 caractères
              </p>
            </div>

            {verifyState.error && verifyState.step === "input" && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="size-4 shrink-0" />
                {verifyState.error}
              </div>
            )}

            {verifyState.step === "input" && (
              <Button
                type="submit"
                size="lg"
                className="w-full gap-2"
                disabled={verifyState.loading || verifyCode.length < 12}
              >
                {verifyState.loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Vérification en cours…
                  </>
                ) : (
                  <>
                    <Search className="size-4" />
                    Vérifier la réservation
                  </>
                )}
              </Button>
            )}

            {verifyState.step === "loading" && (
              <div className="flex flex-col items-center gap-3 py-6">
                <Loader2 className="size-8 text-primary animate-spin" />
                <p className="text-muted-foreground">Vérification du code…</p>
              </div>
            )}

            {verifyState.step === "result" && verifyState.result && (
              <VerificationResultCard
                reservation={verifyState.result}
                collecting={verifyState.collecting}
                completing={verifyState.completing}
                deleting={verifyState.deleting}
                error={verifyState.error}
                onCollect={handleCollect}
                onComplete={handleComplete}
                onDelete={handleDeleteVerified}
                onNewVerification={() => {
                  setVerifyState((prev) => ({
                    ...prev,
                    step: "input",
                    result: null,
                    error: null,
                  }))
                  setVerifyCode("")
                }}
                onClose={() => setVerifyOpen(false)}
              />
            )}
          </form>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setVerifyOpen(false)}>
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODALE : Suppression */}
      <AlertDialog
        open={!!confirmDelete}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer la réservation ?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete
                ? `La réservation ${confirmDelete.code} sera supprimée définitivement. Cette action est irréversible.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmDelete && confirmDeleteReservation(confirmDelete.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer définitivement
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* MODALE : Suppression en lot */}
      <AlertDialog
        open={!!confirmBulkDelete}
        onOpenChange={(open) => !open && setConfirmBulkDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Supprimer {confirmBulkDelete?.count} réservation{confirmBulkDelete && confirmBulkDelete.count > 1 ? "s" : ""} ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Cette action supprimera définitivement les réservations sélectionnées. Elle est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                confirmBulkDelete &&
                confirmBulkDeleteAction(
                  confirmBulkDelete.section,
                  Array.from(
                    confirmBulkDelete.section === "unverified"
                      ? unverifiedSelectedIds
                      : verifiedSelectedIds
                  )
                )
              }
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer définitivement
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
