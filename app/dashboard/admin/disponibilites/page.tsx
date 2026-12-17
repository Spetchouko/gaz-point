"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react"
import { useDebouncedValue } from "@/lib/use-debounced-value";
import Link from "next/link";
import { Search, Package, AlertCircle, ArrowLeft, Clock, User, Truck, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/app/_components/spinner";
import { toast } from "sonner";
import { TablePagination, type TablePaginationData } from "@/app/_components/dashboard/admin/table-pagination"
import { AdminPageHeader, AdminCard, AdminTable, AdminBadge } from "@/app/_components/dashboard/admin";

interface AdminDisponibilite {
  id: string;
  brand: string;
  format: string;
  status: string;
  quantity: number | null;
  reservedQuantity: number | null;
  price: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
  pointId: string;
  vendorId: string;
  pointName: string | null;
  pointDistrict: string | null;
  vendorName: string | null;
  vendorEmail: string | null;
}

const statusLabel = (status: string) => {
  switch (status) {
    case "disponible": return "Disponible";
    case "indisponible": return "Indisponible";
    case "a_confirmer": return "À confirmer";
    default: return status;
  }
};

const statusVariant = (status: string) => {
  switch (status) {
    case "disponible": return "success";
    case "indisponible": return "destructive";
    case "a_confirmer": return "warning";
    default: return "neutral";
  }
};

export default function AdminDisponibilitesPage() {
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("")
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [disponibilites, setDisponibilites] = useState<AdminDisponibilite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<TablePaginationData>({ page: 1, pageSize: 50, total: 0, totalPages: 1 })
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminDisponibilite | null>(null);


  useEffect(() => {
    let cancelled = false;
    async function loadDisponibilites() {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (filterStatus !== "all") params.set("status", filterStatus);
        if (debouncedSearch) params.set("search", debouncedSearch);
        params.set("page", String(page));
        params.set("pageSize", "50");

        const res = await fetch(`/api/admin/disponibilites?${params.toString()}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          credentials: "include",
        });
        if (!res.ok) throw new Error("Impossible de charger les disponibilités");
        const data = await res.json();
        if (!cancelled) {
          setDisponibilites(data.disponibilites ?? []);
          setPagination(data.pagination ?? { page, pageSize: 50, total: 0, totalPages: 1 });
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Impossible de charger les disponibilités");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadDisponibilites();
    return () => { cancelled = true; };
  }, [filterStatus, debouncedSearch, page]);

  const updateStatus = async (id: string, status: string) => {
    setSaving((prev) => new Set([...prev, id]));
    try {
      const res = await fetch(`/api/admin/disponibilites/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Échec de la modification");
      setDisponibilites((prev) =>
        prev.map((d) => (d.id === id ? { ...d, status } : d))
      );
      toast.success("Disponibilité mise à jour avec succès");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la modification");
    } finally {
      setSaving((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (!deleteTarget) return;
    setSaving((prev) => new Set([...prev, id]));
    try {
      const res = await fetch(`/api/admin/disponibilites/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Échec de la suppression");
      }
      setDisponibilites((prev) => prev.filter((d) => d.id !== id));
      setPagination((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
      setDeleteDialog(false);
      setDeleteTarget(null);
      toast.success("Disponibilité supprimée avec succès");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la suppression");
    } finally {
      setSaving((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const filteredDisponibilites = disponibilites.filter((d) => {
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      return (
        d.brand.toLowerCase().includes(q) ||
        d.format.toLowerCase().includes(q) ||
        d.pointName?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Spinner size="lg" />
      </div>
    );
  }

  const columns = [
    {
      key: "bouteille",
      header: "Bouteille",
      render: (d: AdminDisponibilite) => (
        <div className="flex items-center gap-3">
          <Package className="size-4 text-muted-foreground shrink-0" />
          <div className="min-w-0">
            <p className="font-medium text-foreground truncate">{d.brand} {d.format}</p>
            {d.note && <p className="text-xs text-muted-foreground truncate">{d.note}</p>}
          </div>
        </div>
      ),
    },
    {
      key: "point",
      header: "Point de vente",
      render: (d: AdminDisponibilite) => (
        <div>
          <p className="font-medium text-foreground truncate">{d.pointName || "—"}</p>
          {d.pointDistrict && <p className="text-xs text-muted-foreground truncate">{d.pointDistrict}</p>}
        </div>
      ),
    },
    {
      key: "vendeur",
      header: "Vendeur",
      render: (d: AdminDisponibilite) => (
        <span className="text-muted-foreground truncate block max-w-xs">{d.vendorName || "—"}</span>
      ),
    },
    {
      key: "status",
      header: "Statut",
      render: (d: AdminDisponibilite) => (
        <AdminBadge variant={statusVariant(d.status)}>
          {statusLabel(d.status)}
        </AdminBadge>
      ),
    },
    {
      key: "price",
      header: "Prix",
      render: (d: AdminDisponibilite) => (
        <span className={d.price != null ? "font-medium" : "text-muted-foreground"}>
          {d.price != null ? d.price + " FCFA" : "—"}
        </span>
      ),
    },
    {
      key: "quantity",
      header: "Quantité",
      render: (d: AdminDisponibilite) => (
        <span className="text-muted-foreground">
          {d.quantity != null ? d.quantity : "—"}
          {d.reservedQuantity != null && d.reservedQuantity > 0 && (
            <span className="text-xs text-muted-foreground ml-1">({d.reservedQuantity} rés.)</span>
          )}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      className: "text-right",
      headerClassName: "text-right",
      render: (d: AdminDisponibilite) => (
        <div className="flex items-center justify-end gap-2">
          <Select
            value={d.status}
            onValueChange={(value) => updateStatus(d.id, value ?? d.status)}
            disabled={saving.has(d.id)}
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder={statusLabel(d.status)} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="disponible">Disponible</SelectItem>
              <SelectItem value="indisponible">Indisponible</SelectItem>
              <SelectItem value="a_confirmer">À confirmer</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              setDeleteTarget(d);
              setDeleteDialog(true);
            }}
            disabled={saving.has(d.id)}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-section">
      <AdminPageHeader
        title="Gestion des disponibilités"
        subtitle="Consultez et modifiez les disponibilités publiées par les vendeurs"
        icon={<Package className="size-5" />}
        actions={
          <Link href="/dashboard/admin">
            <Button variant="outline">
              <ArrowLeft className="size-4 mr-2" /> Retour
            </Button>
          </Link>
        }
      />

      {error && (
        <AdminCard className="border-red-200 bg-red-50">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-red-600" />
            <span className="text-sm text-red-600">{error}</span>
          </div>
        </AdminCard>
      )}

      <AdminCard>
        <div className="admin-grid admin-grid--4 mb-4">
          <div className="relative flex-1 sm:col-span-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher par marque, format, dépôt..."
              aria-label="Rechercher une disponibilité"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
              className="pl-12 admin-input"
            />
          </div>
          <Select value={filterStatus} onValueChange={(value) => { setFilterStatus(value ?? "all"); setPage(1) }}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Tous les statuts" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              <SelectItem value="disponible">Disponibles</SelectItem>
              <SelectItem value="indisponible">Indisponibles</SelectItem>
              <SelectItem value="a_confirmer">À confirmer</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <AdminTable
          columns={columns}
          data={filteredDisponibilites}
          keyExtractor={(d) => d.id}
          emptyMessage="Aucune disponibilité trouvée"
          emptyIcon={<Package className="size-8" />}
          pagination={pagination}
          onPageChange={setPage}
        />
      </AdminCard>

      {/* Dialog suppression */}
      <Dialog open={deleteDialog} onOpenChange={setDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer la disponibilité</DialogTitle>
            <DialogDescription>
              {deleteTarget ? (
                <>
                  <p className="mb-3">
                    Êtes-vous sûr de vouloir supprimer la disponibilité
                    <strong>{deleteTarget.brand} {deleteTarget.format}</strong>
                    pour le dépôt <strong>{deleteTarget.pointName}</strong> ?
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Cette action est irréversible. La disponibilité sera
                    définitivement supprimée de la base de données.
                  </p>
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteDialog(false)}>
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (deleteTarget) void handleDelete(deleteTarget.id);
              }}
              disabled={!deleteTarget || saving.has(deleteTarget.id)}
            >
              {saving.has(deleteTarget?.id ?? "") ? (
                <Loader2 className="size-4 mr-2 animate-spin" />
              ) : null}
              Supprimer définitivement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}