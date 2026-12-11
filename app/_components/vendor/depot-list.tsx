"use client"

import { useCallback, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  MapPin,
  Phone,
  Package,
  Store,
  Search,
  Filter,
  Clock,
  List,
  Grid,
  Plus,
  RefreshCw,
  Trash2,
  Eye,
  Pencil,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import type { VendorDepotDto } from "@/lib/vendor-dashboard"
import { DepotForm } from "./depot-form"
import { DepotDetailPanel } from "./depot-detail-panel"
import { mapFormToDepot, type DepotFormValues } from "@/lib/depot-form-schema"

type DepotListProps = {
  initialDepots: VendorDepotDto[]
}

export function DepotList({ initialDepots }: DepotListProps) {
  const router = useRouter()
  const [depots, setDepots] = useState<VendorDepotDto[]>(initialDepots)
  const [view, setView] = useState<"table" | "cards">("table")
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all")
  const [sortBy, setSortBy] = useState<"created" | "name">("created")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<VendorDepotDto | null>(null)

  // Sync with server data when parent re-renders (e.g., after router.refresh())
  // Pattern React officiel : ajuster l'état pendant le rendu quand la prop change.
  const [prevInitialDepots, setPrevInitialDepots] = useState(initialDepots)
  if (initialDepots !== prevInitialDepots) {
    setPrevInitialDepots(initialDepots)
    setDepots(initialDepots)
  }

  // Statistiques calculées sur les données réelles
  const stats = useMemo(() => {
    const total = depots.length
    const active = depots.filter((d) => d.isActive).length
    const withAvailability = depots.filter((d) => d.availableCount > 0).length
    const withoutAvailability = total - withAvailability
    return { total, active, withAvailability, withoutAvailability }
  }, [depots])

  const filteredDepots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return depots
      .filter((d) => {
        const matchesSearch =
          !q ||
          d.name.toLowerCase().includes(q) ||
          d.district.toLowerCase().includes(q) ||
          d.address.toLowerCase().includes(q)
        const matchesStatus =
          statusFilter === "all" ||
          (statusFilter === "active" && d.isActive) ||
          (statusFilter === "inactive" && !d.isActive)
        return matchesSearch && matchesStatus
      })
      .sort((a, b) => {
        if (sortBy === "name") {
          return a.name.localeCompare(b.name, "fr")
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
  }, [depots, searchQuery, statusFilter, sortBy])

  const handleUpdate = async (id: string, values: DepotFormValues) => {
    setSubmitting(id)
    try {
      const mapped = mapFormToDepot(values)
      const response = await fetch(`/api/depot/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: mapped.name,
          district: mapped.district,
          address: mapped.address,
          phone: mapped.phone,
          brands: mapped.brands,
          formats: mapped.formats,
          isActive: mapped.isActive,
        }),
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null
        throw new Error(payload?.error || "Erreur lors de la mise à jour")
      }
      const data = await response.json()
      const updated = data.point as VendorDepotDto
      setDepots((prev) => prev.map((d) => (d.id === id ? updated : d)))
      setEditingId(null)
      toast.success("Point de vente mis à jour")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible de mettre à jour le point de vente")
      throw err
    } finally {
      setSubmitting(null)
    }
  }

  const handleDelete = async (id: string) => {
    setDeletingId(id)
    try {
      const response = await fetch(`/api/depot/${id}`, {
        method: "DELETE",
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string; hasDependencies?: boolean; dependencyCount?: number } | null
        if (response.status === 409 && payload?.hasDependencies) {
          toast.error(`Impossible de supprimer : ${payload.dependencyCount} disponibilité(s) y sont associée(s). Supprimez-les d'abord.`)
          return
        }
        throw new Error(payload?.error || "Erreur lors de la suppression")
      }
      setDepots((prev) => prev.filter((d) => d.id !== id))
      setDeleteTarget(null)
      if (detailId === id) setDetailId(null)
      toast.success("Point de vente supprimé")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible de supprimer le point de vente")
    } finally {
      setDeletingId(null)
    }
  }

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      router.refresh()
      // Small delay to show feedback; router.refresh triggers server re-render
      await new Promise((r) => setTimeout(r, 300))
    } finally {
      setRefreshing(false)
    }
  }, [router])

  const editingDepot = editingId ? depots.find((d) => d.id === editingId) : null

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* En-tête du module */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">Mes points de vente</h1>
          <p className="text-sm text-muted-foreground break-words">
            Gérez et organisez l'ensemble de vos dépôts de gaz.
            <span className="ml-2 font-medium whitespace-nowrap text-foreground">
              {stats.total} point{stats.total !== 1 ? "s" : ""} de vente
            </span>
          </p>
        </div>
        <Button
          size="sm"
          className="min-h-11 w-full shrink-0 bg-primary text-primary-foreground hover:bg-primary/90 sm:min-h-7 sm:w-auto"
          render={
            <Link href="/dashboard/depot/points/nouveau">
              <Plus className="size-4 mr-2" aria-hidden />
              Ajouter un point de vente
            </Link>
          }
        />
      </div>

      {/* Tableau de bord statistique */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <StatCard
          title="Total des points de vente"
          value={stats.total}
          icon={Store}
          iconClassName="bg-primary/10 text-primary"
        />
        <StatCard
          title="Actifs"
          value={stats.active}
          icon={Package}
          iconClassName="bg-emerald-500/10 text-emerald-600"
        />
        <StatCard
          title="Avec disponibilités publiées"
          value={stats.withAvailability}
          icon={Package}
          iconClassName="bg-blue-500/10 text-blue-600"
        />
        <StatCard
          title="Sans disponibilité"
          value={stats.withoutAvailability}
          icon={Clock}
          iconClassName="bg-muted text-muted-foreground"
        />
      </div>

      {/* Barre d'outils */}
      <Card>
        <CardHeader className="p-3 sm:p-4">
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden />
              <Input
                placeholder="Rechercher par nom, ville ou quartier…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="min-h-11 pl-10 sm:min-h-8"
                aria-label="Rechercher un point de vente"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
              >
                <SelectTrigger aria-label="Filtrer par statut" className="min-h-11 w-full sm:min-h-8 sm:w-[160px]">
                  <Filter className="mr-2 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="active">Actifs</SelectItem>
                  <SelectItem value="inactive">Inactifs</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={sortBy}
                onValueChange={(v) => setSortBy(v as typeof sortBy)}
              >
                <SelectTrigger aria-label="Trier par" className="min-h-11 w-full sm:min-h-8 sm:w-[180px]">
                  <SelectValue placeholder="Tri par date" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="created">Date de création</SelectItem>
                  <SelectItem value="name">Nom du dépôt</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={refreshing || submitting !== null}
                className="min-h-11 w-full shrink-0 justify-center gap-2 sm:min-h-8 sm:w-auto"
              >
                <RefreshCw className={cn("size-4", refreshing && "animate-spin")} aria-hidden />
                Actualiser
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Sélecteur de vue */}
      <div className="flex items-center gap-2 text-xs">
        <span className="text-muted-foreground font-medium">Affichage :</span>
        <div className="flex items-center gap-1 border border-border rounded-lg p-1" role="tablist" aria-label="Choisir le mode d'affichage">
          <Button
            size="icon-sm"
            variant={view === "table" ? "default" : "ghost"}
            onClick={() => setView("table")}
            aria-label="Vue tableau"
            aria-pressed={view === "table"}
            className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
          >
            <List className="size-4" aria-hidden />
          </Button>
          <Button
            size="icon-sm"
            variant={view === "cards" ? "default" : "ghost"}
            onClick={() => setView("cards")}
            aria-label="Vue cartes"
            aria-pressed={view === "cards"}
            className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
          >
            <Grid className="size-4" aria-hidden />
          </Button>
        </div>
        <span className="text-muted-foreground ml-auto">
          {filteredDepots.length} résultat{filteredDepots.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Affichage */}
      {filteredDepots.length === 0 ? (
        searchQuery || statusFilter !== "all" ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center space-y-3">
              <Search className="size-10 text-muted-foreground" aria-hidden />
              <div>
                <h3 className="text-sm font-semibold text-foreground">Aucun résultat</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Aucun point de vente ne correspond à votre recherche. Essayez un autre terme ou réinitialisez les filtres.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("")
                  setStatusFilter("all")
                }}
              >
                Réinitialiser les filtres
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center space-y-3">
              <Store className="size-10 text-muted-foreground" aria-hidden />
              <div>
                <h3 className="text-sm font-semibold text-foreground">Aucun point de vente</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Créez votre premier dépôt pour commencer à publier vos disponibilités.
                </p>
              </div>
              <Button
                size="sm"
                render={
                  <Link href="/dashboard/depot/points/nouveau">
                    <Plus className="size-4 mr-2" aria-hidden />
                    Créer mon premier point de vente
                  </Link>
                }
              />
            </CardContent>
          </Card>
        )
      ) : view === "table" ? (
        <>
          {/* Tableau réservé aux écrans larges : en dessous, les cartes restent lisibles sans défilement horizontal */}
          <div className="hidden lg:block">
            <DepotTable
              depots={filteredDepots}
              onEdit={setEditingId}
              onDelete={(d) => setDeleteTarget(d)}
              onDetail={setDetailId}
              deletingId={deletingId}
              submittingId={submitting}
            />
          </div>
          <div className="lg:hidden">
            <DepotCards
              depots={filteredDepots}
              onEdit={setEditingId}
              onDelete={(d) => setDeleteTarget(d)}
              onDetail={setDetailId}
              deletingId={deletingId}
              submittingId={submitting}
            />
          </div>
        </>
      ) : (
        <DepotCards
          depots={filteredDepots}
          onEdit={setEditingId}
          onDelete={(d) => setDeleteTarget(d)}
          onDetail={setDetailId}
          deletingId={deletingId}
          submittingId={submitting}
        />
      )}

      {/* Formulaire de modification (fenêtre modale centrée) */}
      <Dialog open={editingId !== null} onOpenChange={(open) => !open && setEditingId(null)}>
        <DialogContent className="w-full max-w-[560px] max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle>Modifier le point de vente</DialogTitle>
            <DialogDescription>Mettez à jour les informations de votre dépôt.</DialogDescription>
          </DialogHeader>
          {editingDepot && (
            <div className="min-w-0 p-2 sm:p-4">
              <DepotForm
                mode="edit"
                initialValues={{
                  name: editingDepot.name,
                  district: editingDepot.district,
                  address: editingDepot.address,
                  addressComplement: "",
                  phone: editingDepot.phone ?? "",
                  brands: editingDepot.brands,
                  formats: editingDepot.formats,
                  isActive: editingDepot.isActive,
                }}
                onSuccess={(values) => handleUpdate(editingId!, values)}
                cancelHref="/dashboard/depot/points"
                isSubmitting={submitting === editingId}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmation de suppression */}
      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce point de vente ?</AlertDialogTitle>
            <AlertDialogDescription>
              Vous êtes sur le point de supprimer « {deleteTarget?.name} ».
              {deleteTarget && deleteTarget.availableCount > 0 ? (
                <> Ce point possède {deleteTarget.availableCount} disponibilité(s) : la suppression sera refusée tant qu'elles ne sont pas supprimées.</>
              ) : (
                <> Cette action est irréversible.</>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingId !== null} className="min-h-11 sm:min-h-9">Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                if (deleteTarget) void handleDelete(deleteTarget.id)
              }}
              disabled={deletingId !== null}
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90 sm:min-h-9"
            >
              {deletingId ? "Suppression…" : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Fiche détaillée */}
      {detailId && (
        <DepotDetailPanel
          depotId={detailId}
          onClose={() => setDetailId(null)}
          onEdit={(id) => {
            setDetailId(null)
            setEditingId(id)
          }}
          onDelete={(id) => {
            const d = depots.find((x) => x.id === id)
            if (d) setDeleteTarget(d)
          }}
        />
      )}
    </div>
  )
}

function StatCard({
  title,
  value,
  icon: Icon,
  iconClassName,
}: {
  title: string
  value: number
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  iconClassName: string
}) {
  return (
    <Card className="border-border">
      <CardHeader className="flex flex-row items-center justify-between gap-3 p-4 space-y-0">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide break-words">{title}</p>
          <p className="text-2xl font-bold text-foreground tabular-nums mt-0.5">{value}</p>
        </div>
        <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", iconClassName)}>
          <Icon className="size-5" aria-hidden />
        </div>
      </CardHeader>
    </Card>
  )
}

function DepotTable({
  depots,
  onEdit,
  onDelete,
  onDetail,
  deletingId,
  submittingId,
}: {
  depots: VendorDepotDto[]
  onEdit: (id: string) => void
  onDelete: (depot: VendorDepotDto) => void
  onDetail: (id: string) => void
  deletingId: string | null
  submittingId: string | null
}) {
  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Point de vente</TableHead>
                <TableHead>Localisation</TableHead>
                <TableHead>Téléphone</TableHead>
                <TableHead className="text-center">Disponibilités</TableHead>
                <TableHead className="text-center">Statut</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {depots.map((depot) => (
                <TableRow
                  key={depot.id}
                  className={cn(
                    "hover:bg-muted/50",
                    submittingId === depot.id && "opacity-50 pointer-events-none"
                  )}
                >
                  <TableCell className="max-w-60 font-medium text-foreground">
                    <button
                      type="button"
                      onClick={() => onDetail(depot.id)}
                      className="hover:text-primary hover:underline text-left font-medium break-words"
                    >
                      {depot.name}
                    </button>
                  </TableCell>
                  <TableCell className="max-w-64 text-sm text-muted-foreground">
                    <span className="inline-flex items-start gap-1.5">
                      <MapPin className="size-3.5 mt-0.5 shrink-0" aria-hidden />
                      <span className="break-words">{depot.district}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {depot.phone ? (
                      <a href={`tel:${depot.phone.replace(/\D/g, "")}`} className="hover:text-primary hover:underline">
                        {depot.phone}
                      </a>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-center font-medium tabular-nums text-foreground">
                    {depot.availableCount ?? 0}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge
                      variant="outline"
                      className={cn(
                        depot.isActive
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "border-border bg-muted text-muted-foreground"
                      )}
                    >
                      {depot.isActive ? "Actif" : "Inactif"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => onDetail(depot.id)}
                        disabled={submittingId === depot.id}
                        aria-label={`Voir ${depot.name}`}
                        title="Voir"
                      >
                        <Eye className="size-4" aria-hidden />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => onEdit(depot.id)}
                        disabled={submittingId === depot.id}
                        aria-label={`Modifier ${depot.name}`}
                        title="Modifier"
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => onDelete(depot)}
                        disabled={deletingId === depot.id || submittingId === depot.id}
                        aria-label={`Supprimer ${depot.name}`}
                        title="Supprimer"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}

function DepotCards({
  depots,
  onEdit,
  onDelete,
  onDetail,
  deletingId,
  submittingId,
}: {
  depots: VendorDepotDto[]
  onEdit: (id: string) => void
  onDelete: (depot: VendorDepotDto) => void
  onDetail: (id: string) => void
  deletingId: string | null
  submittingId: string | null
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
      {depots.map((depot) => (
        <Card
          key={depot.id}
          className={cn(
            "group relative flex min-w-0 flex-col overflow-hidden border-border shadow-sm transition hover:border-primary/40 hover:shadow-md",
            submittingId === depot.id && "opacity-60 pointer-events-none"
          )}
        >
          <div className="flex items-start gap-3 p-4 pb-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Store className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="truncate font-semibold text-foreground">{depot.name}</h3>
              <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span className="line-clamp-2">{depot.district}</span>
              </p>
            </div>
            <Badge
              variant="outline"
              className={cn(
                "shrink-0",
                depot.isActive
                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-border bg-muted text-muted-foreground"
              )}
            >
              {depot.isActive ? "Actif" : "Inactif"}
            </Badge>
          </div>
          <div className="p-4 space-y-2 text-xs text-muted-foreground flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <Phone className="size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">{depot.phone || "Téléphone non renseigné"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Package className="size-3.5 shrink-0" aria-hidden />
              <span>
                {depot.availableCount ?? 0} disponibilité{(depot.availableCount ?? 0) !== 1 ? "s" : ""}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-border/70 p-3">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDetail(depot.id)}
              disabled={submittingId === depot.id}
              className="min-h-11 flex-1 sm:min-h-7"
            >
              <Eye className="size-3.5 mr-1.5" aria-hidden />
              Voir
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onEdit(depot.id)}
              disabled={submittingId === depot.id}
              className="min-h-11 flex-1 sm:min-h-7"
            >
              <Pencil className="size-3.5 mr-1.5" aria-hidden />
              Modifier
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onDelete(depot)}
              disabled={deletingId === depot.id || submittingId === depot.id}
              aria-label={`Supprimer ${depot.name}`}
              className="min-h-11 min-w-11 px-2 text-destructive hover:text-destructive hover:bg-destructive/10 sm:min-h-7 sm:min-w-7"
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </div>
        </Card>
      ))}
    </div>
  )
}
