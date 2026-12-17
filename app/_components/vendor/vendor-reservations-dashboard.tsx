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

export function VendorReservationsDashboard({
  depotName,
}: {
  depotName: string | null
}) {
  const router = useRouter()
  const verifyFormRef = useRef<HTMLFormElement | null>(null)
  const [items, setItems] = useState<VendorReservationDto[]>([])
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [error, setError] = useState<ActionError | null>(null)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  // Verification modal state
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

  // Pagination state for each section
  const [unverifiedPage, setUnverifiedPage] = useState(1)
  const [verifiedPage, setVerifiedPage] = useState(1)
  const [unverifiedPageSize, setUnverifiedPageSize] = useState(10)
  const [verifiedPageSize, setVerifiedPageSize] = useState(10)
  const [unverifiedTotal, setUnverifiedTotal] = useState(0)
  const [verifiedTotal, setVerifiedTotal] = useState(0)
  const [unverifiedTotalPages, setUnverifiedTotalPages] = useState(0)
  const [verifiedTotalPages, setVerifiedTotalPages] = useState(0)

  // Selection state for bulk delete
  const [unverifiedSelectedIds, setUnverifiedSelectedIds] = useState<Set<string>>(new Set())
  const [verifiedSelectedIds, setVerifiedSelectedIds] = useState<Set<string>>(new Set())
  const [unverifiedSelectAll, setUnverifiedSelectAll] = useState(false)
  const [verifiedSelectAll, setVerifiedSelectAll] = useState(false)

  // Delete confirmation state
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; code: string } | null>(null)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState<{ section: "unverified" | "verified"; count: number } | null>(null)

  // Fetch data from server
  const fetchReservations = useCallback(async (section: "unverified" | "verified", page: number, pageSize: number) => {
    try {
      const params = new URLSearchParams()
      params.set("section", section)
      params.set("page", String(page))
      params.set("pageSize", String(pageSize))
      if (search.trim()) params.set("search", search.trim())
      if (statusFilter !== "all" && section === "verified") params.set("status", statusFilter)

      const data = await requestJson<{
        reservations: VendorReservationDto[]
        pagination: { total: number; page: number; pageSize: number; totalPages: number }
      }>(`/api/reservation/vendor-paginated?${params.toString()}`)

      return data
    } catch (err) {
      console.error(`[${section}] fetch error:`, err)
      throw err
    }
  }, [search, statusFilter])

  const loadUnverified = useCallback(async () => {
    const data = await fetchReservations("unverified", unverifiedPage, unverifiedPageSize)
    setItems((prev) => {
      const existingVerified = prev.filter(r => r.status !== "pending" && r.status !== "en_attente")
      return [...data.reservations, ...existingVerified]
    })
    setUnverifiedTotal(data.pagination.total)
    setUnverifiedTotalPages(data.pagination.totalPages)
  }, [fetchReservations, unverifiedPage, unverifiedPageSize])

  const loadVerified = useCallback(async () => {
    const data = await fetchReservations("verified", verifiedPage, verifiedPageSize)
    setItems((prev) => {
      const existingUnverified = prev.filter(r => r.status === "pending" || r.status === "en_attente")
      return [...existingUnverified, ...data.reservations]
    })
    setVerifiedTotal(data.pagination.total)
    setVerifiedTotalPages(data.pagination.totalPages)
  }, [fetchReservations, verifiedPage, verifiedPageSize])

  // Initial load and when pagination changes
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      try {
        const [unverifiedData, verifiedData] = await Promise.all([
          fetchReservations("unverified", 1, unverifiedPageSize),
          fetchReservations("verified", 1, verifiedPageSize),
        ])
        if (cancelled) return
        setItems([...unverifiedData.reservations, ...verifiedData.reservations])
        setUnverifiedTotal(unverifiedData.pagination.total)
        setUnverifiedTotalPages(unverifiedData.pagination.totalPages)
        setVerifiedTotal(verifiedData.pagination.total)
        setVerifiedTotalPages(verifiedData.pagination.totalPages)
      } catch (err) {
        if (cancelled) return
        setError({
          message: err instanceof Error ? err.message : "Erreur lors du chargement",
          retry: () => window.location.reload(),
        })
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [unverifiedPageSize, verifiedPageSize])

  // Load unverified when page changes
  useEffect(() => {
    if (unverifiedPage > 0) {
      loadUnverified()
    }
  }, [unverifiedPage, loadUnverified])

  // Load verified when page changes
  useEffect(() => {
    if (verifiedPage > 0) {
      loadVerified()
    }
  }, [verifiedPage, loadVerified])

  // Reset selection when page or filters change
  useEffect(() => {
    setUnverifiedSelectedIds(new Set())
    setUnverifiedSelectAll(false)
  }, [unverifiedPage, search, statusFilter])

  useEffect(() => {
    setVerifiedSelectedIds(new Set())
    setVerifiedSelectAll(false)
  }, [verifiedPage, search, statusFilter])

  // Sync with server data after router.refresh()
  const [syncedReservations, setSyncedReservations] = useState<VendorReservationDto[]>([])
  if (syncedReservations.length === 0 && items.length > 0) {
    setSyncedReservations(items)
  }

  // Split reservations into unverified (pending/en_attente) and verified (others)
  const unverifiedReservations = items.filter(
    (r) => r.status === "pending" || r.status === "en_attente"
  )
  const verifiedReservations = items.filter(
    (r) => r.status !== "pending" && r.status !== "en_attente"
  )

  const runAction = useCallback(
    async (action: () => Promise<void>, successMessage: string, reservationId?: string) => {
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
    },
    [router]
  )

  const updateStatus = useCallback(
    (reservation: VendorReservationDto, action: string) => {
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
    async (section: "unverified" | "verified", ids: string[]) => {
      setConfirmBulkDelete({ section, count: ids.length })
    },
    []
  )

  const confirmBulkDeleteAction = useCallback(
    async (section: "unverified" | "verified", ids: string[]) => {
      const uniqueIds = [...new Set(ids)]
      if (uniqueIds.length === 0) return
      try {
        // Une seule requête en masse côté serveur (suppression + libération
        // du stock groupées) : l'ancien enchaînement de DELETE unitaires
        // séquentiels dépassait le délai client dès qu'une requête traînait,
        // laissait des suppressions partielles et un rejet non géré.
        const payload = await requestJson<{ ok: boolean; count?: number; deletedIds?: string[] }>(
          "/api/reservation/bulk-delete",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: uniqueIds, scope: "vendor" }),
          },
          { timeoutMs: 30_000 }
        )
        const deletedIds =
          payload.deletedIds && payload.deletedIds.length > 0
            ? payload.deletedIds
            : uniqueIds
        const deletedCount = payload.count ?? deletedIds.length
        setItems((current) => current.filter((item) => !deletedIds.includes(item.id)))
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

  // Verification modal handlers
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

      setVerifyState((prev) => ({ ...prev, loading: true, error: null, code: normalized }))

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
            ? { ...item, status: "collected", collectedAt: new Date().toISOString() }
            : item
        )
      )

      setVerifyState((prev) => ({
        ...prev,
        collecting: false,
        result: prev.result
          ? { ...prev.result, status: "collected", collectedAt: new Date().toISOString() }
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
        body: JSON.stringify({ action: "terminee", reservationId: verifyState.result.id }),
      })

      setItems((current) =>
        current.map((item) =>
          item.id === verifyState.result!.id
            ? { ...item, status: "terminee", collectedAt: new Date().toISOString() }
            : item
        )
      )

      setVerifyState((prev) => ({
        ...prev,
        completing: false,
        result: prev.result
          ? { ...prev.result, status: "terminee", collectedAt: new Date().toISOString() }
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

      setItems((current) => current.filter((item) => item.id !== verifyState.result!.id))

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

  // Effect to reset verification modal when closed
  useEffect(() => {
    if (!verifyOpen) {
      resetVerifyState()
    }
  }, [verifyOpen, resetVerifyState])

  // Selection handlers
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

      {error && <VendorErrorState message={error.message} onRetry={error.retry} />}

      {/* SECTION A: VÉRIFICATION - Carte centrée */}
      <Card className="w-full max-w-[430px] mx-auto shadow-lg rounded-2xl bg-card border-border">
        <CardContent className="px-6 py-8 sm:px-8 space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-xl font-semibold text-foreground">Vérifier une réservation</h2>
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
                  const cleaned = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12)
                  setVerifyCode(cleaned)
                  setVerifyState(prev => ({ ...prev, error: null }))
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
                className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive animate-in shake-in"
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
                  setVerifyState((prev) => ({ ...prev, step: "input", result: null, error: null }))
                  setVerifyCode("")
                }}
              />
            )}
          </form>
        </CardContent>
      </Card>

      {/* SECTION B: RÉSERVATIONS REÇUES (Non vérifiées) - Mode confidentiel */}
      <VendorSectionCard
        title="Réservations reçues"
        description={`${unverifiedTotal} en attente de vérification`}
        contentClassName="p-0"
      >
        {(isLoading || unverifiedReservations.length === 0) && unverifiedTotal === 0 ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-8 text-muted-foreground animate-spin" />
          </div>
        ) : unverifiedReservations.length === 0 ? (
          <VendorEmptyState
            icon={Calendar}
            title="Aucune réservation en attente"
            description="Les nouvelles réservations de vos clients apparaîtront ici. Elles restent confidentielles jusqu'à vérification."
          />
        ) : (
          <>
            {/* Selection header */}
            {(unverifiedSelectedIds.size > 0) && (
              <div className="flex items-center justify-between px-4 py-2 border-b border-border/50 bg-muted/30">
                <span className="text-sm font-medium text-foreground">
                  {unverifiedSelectedIds.size} sélectionnée{unverifiedSelectedIds.size > 1 ? "s" : ""}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleBulkDelete("unverified", Array.from(unverifiedSelectedIds))}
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

            {/* Pagination */}
            <VendorPagination
              currentPage={unverifiedPage}
              totalPages={unverifiedTotalPages}
              totalItems={unverifiedTotal}
              pageSize={unverifiedPageSize}
              onPageChange={setUnverifiedPage}
              onPageSizeChange={(size) => { setUnverifiedPageSize(size); setUnverifiedPage(1); }}
              sectionName="Réservations reçues"
            />
          </>
        )}
      </VendorSectionCard>

      {/* SECTION C: RÉSERVATIONS VÉRIFIÉES */}
      <VendorSectionCard
        title="Réservations vérifiées"
        description={`${verifiedTotal} résultat${verifiedTotal > 1 ? "s" : ""}`}
        contentClassName="p-0"
      >
        {(isLoading || verifiedReservations.length === 0) && verifiedTotal === 0 ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-8 text-muted-foreground animate-spin" />
          </div>
        ) : verifiedReservations.length === 0 ? (
          <VendorEmptyState
            icon={CheckCircle2}
            title="Aucune réservation vérifiée"
            description="Les réservations vérifiées apparaîtront ici avec leurs statuts et actions disponibles."
          />
        ) : (
          <>
            {/* Filters & Selection header */}
            <div className="p-3 border-b border-border/70">
              <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                <div className="relative">
                  <Search
                    className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Filtrer par code, client, marque, dépôt…"
                    className="pl-9"
                    aria-label="Rechercher une réservation"
                  />
                </div>
                <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value ?? "all")}>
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

            {/* Selection bar */}
            {(verifiedSelectedIds.size > 0) && (
              <div className="flex items-center justify-between px-4 py-2 border-b border-border/50 bg-muted/30">
                <span className="text-sm font-medium text-foreground">
                  {verifiedSelectedIds.size} sélectionnée{verifiedSelectedIds.size > 1 ? "s" : ""}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleBulkDelete("verified", Array.from(verifiedSelectedIds))}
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
                const canConfirm = item.status === "pending" || item.status === "en_attente"
                const canCollect = item.status === "confirmed"
                const canComplete = item.status === "confirmed" || item.status === "collected"
                const canCancel =
                  item.status === "pending" ||
                  item.status === "en_attente" ||
                  item.status === "confirmed"
                const isBusy = busyIds.has(item.id)
                const isCollected = item.status === "collected"
                const isTerminee = item.status === "terminee"
                const isCancelled = item.status === "cancelled"
                const isExpired = item.status === "expired"
                const isSelected = verifiedSelectedIds.has(item.id)

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "p-4 hover:bg-muted/30 transition-colors",
                      isSelected && "bg-primary/5 ring-2 ring-primary ring-offset-2"
                    )}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleVerifiedSelection(item.id)}
                          className="size-4 rounded border-border text-primary focus:ring-primary shrink-0"
                          aria-label={`Sélectionner ${item.reservationCode}`}
                        />
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          <Package className="size-5" />
                        </div>
                        <div className="min-w-0 flex-1">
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
                            // TODO: Open detail dialog
                          }}
                          className="h-8 w-8"
                          aria-label={`Consulter ${item.reservationCode}`}
                        >
                          <Eye className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Pagination */}
            <VendorPagination
              currentPage={verifiedPage}
              totalPages={verifiedTotalPages}
              totalItems={verifiedTotal}
              pageSize={verifiedPageSize}
              onPageChange={setVerifiedPage}
              onPageSizeChange={(size) => { setVerifiedPageSize(size); setVerifiedPage(1); }}
              sectionName="Réservations vérifiées"
            />
          </>
        )}
      </VendorSectionCard>

      {/* Verification Modal */}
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
              Saisissez le code de réservation présenté par le client pour accéder aux détails
              et effectuer les actions nécessaires.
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
                  const cleaned = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12)
                  setVerifyCode(cleaned)
                  setVerifyState(prev => ({ ...prev, error: null }))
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
                disabled={verifyState.loading || !canVerify}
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
              />
            )}

            <DialogFooter>
              <Button variant="ghost" onClick={() => setVerifyOpen(false)}>
                Fermer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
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

      {/* Bulk Delete Confirmation Dialog */}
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
              onClick={() => confirmBulkDelete && confirmBulkDeleteAction(confirmBulkDelete.section, Array.from(confirmBulkDelete.section === "unverified" ? unverifiedSelectedIds : verifiedSelectedIds))}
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
}) {
  const statusConfig: Record<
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

  const config = statusConfig[reservation.status] ?? statusConfig.confirmed
  const isExpired = reservation.isExpired
  const canCollect = reservation.status === "confirmed" && !isExpired
  const canComplete = (reservation.status === "confirmed" || reservation.status === "collected") && !isExpired
  const isFinal = reservation.status === "terminee" || reservation.status === "cancelled" || reservation.status === "expired"

  return (
    <div className="space-y-4 animate-in slide-in-from-top-2 duration-300">
      {/* Success header */}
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

      {/* Details grid */}
      <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <DetailItem label="Client" value={reservation.clientName} icon={<Package className="size-3.5" />} />
          {reservation.clientPhone && (
            <DetailItem
              label="Téléphone"
              value={reservation.clientPhone}
              icon={<Phone className="size-3.5" />}
            />
          )}
          <DetailItem
            label="Bouteille"
            value={`${reservation.brand} ${reservation.format}`}
            icon={<Package className="size-3.5" />}
            subValue={`${reservation.quantity} bouteille${reservation.quantity > 1 ? "s" : ""}`}
          />
          <DetailItem
            label="Dépôt"
            value={reservation.pointName}
            icon={<MapPin className="size-3.5" />}
            subValue={`${reservation.pointAddress}, ${reservation.pointDistrict}`}
          />
          <DetailItem
            label="Montant total"
            value={reservation.depotAmount != null ? formatPrice(reservation.depotAmount) : formatPrice(reservation.amount)}
            icon={<Package className="size-3.5" />}
            subValue={AMOUNT_LABELS[reservation.amountType] ?? reservation.amountType}
          />
          <DetailItem
            label="Réservée le"
            value={formatDateTime(reservation.reservedAt)}
            icon={<Calendar className="size-3.5" />}
          />
          {reservation.cancellationDeadline && (
            <DetailItem
              label="Limite annulation"
              value={formatDateTime(reservation.cancellationDeadline)}
              icon={<Calendar className="size-3.5" />}
            />
          )}
          {reservation.expiresAt && (
            <DetailItem
              label="Expire le"
              value={formatDateTime(reservation.expiresAt)}
              icon={<AlertCircle className="size-3.5" />}
            />
          )}
        </div>

        {/* Fee breakdown */}
        {(reservation.reservationFee != null ||
          reservation.deliveryFee != null ||
          reservation.gasPrice != null ||
          reservation.exchangeFee != null ||
          reservation.gasSaleFee != null) && (
          <div className="pt-3 border-t border-border/50">
            <h5 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              Détail des frais
            </h5>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              {reservation.reservationFee != null && (
                <FeeRow label="Frais réservation" value={formatPrice(reservation.reservationFee)} />
              )}
              {reservation.deliveryFee != null && reservation.deliveryFee > 0 && (
                <FeeRow label="Livraison" value={formatPrice(reservation.deliveryFee)} />
              )}
              {reservation.gasPrice != null && (
                <FeeRow label="Prix gaz (unité)" value={formatPrice(reservation.gasPrice)} />
              )}
              {reservation.exchangeFee != null && (
                <FeeRow label="Échange" value={formatPrice(reservation.exchangeFee)} />
              )}
              {reservation.gasSaleFee != null && (
                <FeeRow label="Vente bouteille" value={formatPrice(reservation.gasSaleFee)} />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Status-specific messages */}
      {reservation.status === "collected" && (
        <div className={cn("rounded-lg p-3 text-center flex items-center justify-center gap-2", config.bg, config.border)}>
          <CheckCircle className={cn("size-4", config.color)} />
          <span className={cn("font-medium", config.color)}>
            Bouteille déjà retirée le {reservation.collectedAt ? formatDateTime(reservation.collectedAt) : ""}
          </span>
        </div>
      )}

      {reservation.status === "terminee" && (
        <div className={cn("rounded-lg p-3 text-center flex items-center justify-center gap-2", config.bg, config.border)}>
          <CheckCircle2 className={cn("size-4", config.color)} />
          <span className={cn("font-medium", config.color)}>Réservation terminée</span>
        </div>
      )}

      {reservation.status === "cancelled" && (
        <div className={cn("rounded-lg p-3 text-center flex items-center justify-center gap-2", config.bg, config.border)}>
          <XCircle className={cn("size-4", config.color)} />
          <span className={cn("font-medium", config.color)}>Réservation annulée</span>
        </div>
      )}

      {reservation.status === "expired" && (
        <div className={cn("rounded-lg p-3 text-center flex items-center justify-center gap-2", config.bg, config.border)}>
          <AlertCircle className={cn("size-4", config.color)} />
          <span className={cn("font-medium", config.color)}>Réservation expirée</span>
        </div>
      )}

      {isExpired && reservation.status === "confirmed" && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-3 text-center">
          <p className="text-amber-700 font-medium flex items-center justify-center gap-2">
            <AlertCircle className="size-4" />
            Cette réservation a expirée et ne peut plus être honorée
          </p>
        </div>
      )}

      {/* Actions */}
      {!isFinal && (
        <div className="space-y-2 pt-2">
          {canCollect && (
            <Button
              onClick={onCollect}
              disabled={collecting}
              className="w-full gap-2 bg-success hover:bg-success/90 text-success-foreground"
            >
              {collecting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Confirmation du retrait…
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4" />
                  Retirer la bouteille
                </>
              )}
            </Button>
          )}
          {canComplete && reservation.status !== "collected" && (
            <Button
              onClick={onComplete}
              disabled={completing}
              className="w-full gap-2"
            >
              {completing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Clôture en cours…
                </>
              ) : (
                <>
                  <RotateCcw className="size-4" />
                  Terminer la réservation
                </>
              )}
            </Button>
          )}
          {(reservation.status === "confirmed" || reservation.status === "collected") && (
            <Button
              variant="destructive"
              onClick={onDelete}
              disabled={deleting}
              className="w-full gap-2"
            >
              {deleting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Suppression…
                </>
              ) : (
                <>
                  <Trash2 className="size-4" />
                  Supprimer la réservation
                </>
              )}
            </Button>
          )}
        </div>
      )}

      {isFinal && (
        <div className="pt-2">
          <Button variant="outline" onClick={onNewVerification} className="w-full gap-2">
            <RotateCcw className="size-4" />
            Vérifier un autre code
          </Button>
        </div>
      )}
    </div>
  )
}

function DetailItem({
  label,
  value,
  icon,
  subValue,
}: {
  label: string
  value: string
  icon: React.ReactNode
  subValue?: string
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground flex items-center gap-1">
        {icon}
        {label}
      </p>
      <p className="font-medium text-foreground">{value}</p>
      {subValue && <p className="text-xs text-muted-foreground">{subValue}</p>}
    </div>
  )
}

function FeeRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground whitespace-nowrap">{value}</span>
    </div>
  )
}