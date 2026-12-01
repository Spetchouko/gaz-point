"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Users,
  Store,
  Package,
  Calendar,
  Clock,
  AlertCircle,
  MapPin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { Spinner } from "@/app/_components/spinner";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { AdminPageHeader, AdminStatCard, AdminCard, AdminBadge } from "@/app/_components/dashboard/admin";

interface OverviewStats {
  users: {
    total: number;
    clients: number;
    vendors: number;
    admins: number;
    collaborateurs: number;
    active: number;
    newUsersPeriod: number;
    newVendorsPeriod: number;
    newCollaborateursPeriod: number;
  };
  points: {
    total: number;
    active: number;
    createdPeriod: number;
  };
  disponibilites: {
    total: number;
    active: number;
    publishedPeriod: number;
  };
  reservations: {
    total: number;
    pending: number;
    confirmed: number;
    collected: number;
    cancelled: number;
    month: number;
  };
  revenue: {
    confirmed: number;
  };
  charts: {
    reservationsByDay: Array<{ date: string; count: number }>;
    usersByDay: Array<{ date: string; count: number }>;
  };
}

const formatDateFr = (iso: string) => {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

export default function AdminOverviewPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadStats() {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (from) params.set("from", from);
        if (to) params.set("to", to);

        const res = await fetch(`/api/admin/overview?${params.toString()}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          credentials: "include",
        });
        if (!res.ok) throw new Error("Impossible de charger les statistiques");
        const data = await res.json();
        if (!cancelled) {
          setStats(data);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Impossible de charger les statistiques");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadStats();
    return () => { cancelled = true; };
  }, [from, to]);

  const defaultFrom = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);
  const defaultTo = new Date().toISOString().slice(0, 10);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Spinner size="lg" />
        <p className="text-muted-foreground mt-4">Chargement des statistiques…</p>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertCircle className="size-12 text-muted-foreground mb-4" />
        <p className="text-sm text-muted-foreground">{error || "Erreur inconnue"}</p>
        <Button onClick={() => window.location.reload()} variant="outline">
          Réessayer
        </Button>
      </div>
    );
  }

  const u = stats.users;
  const p = stats.points;
  const d = stats.disponibilites;
  const r = stats.reservations;
  const rev = stats.revenue;

  return (
    <div className="admin-section space-y-8">
      {/* Page Header */}
      <AdminPageHeader
        title="Vue d'ensemble"
        subtitle="Statistiques et activité de la plateforme GazPoints"
        icon={<LayoutDashboard className="size-5" />}
        actions={
          <>
            <div className="flex flex-col sm:flex-row gap-2 items-center justify-center">
              <label className="sr-only">Date de début</label>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="admin-input admin-input--sm w-[150px]"
              />
              <label className="sr-only">Date de fin</label>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="admin-input admin-input--sm w-[150px]"
              />
              <Button
                onClick={() => { setFrom(defaultFrom); setTo(defaultTo); }}
                variant="outline"
                size="sm"
              >
                Mois en cours
              </Button>
            </div>
            <Link href="/dashboard/admin/analytics">
              <Button variant="outline">Rapports détaillés</Button>
            </Link>
          </>
        }
      />

      {(from || to) && (
        <div className="flex items-center gap-3">
          <span className="text-sm text-green-700">
            Filtre de période :{" "}
            <span className="font-semibold text-green-700">
              {from ? formatDateFr(from) : "début"} —{" "}
              {to ? formatDateFr(to) : "aujourd'hui"}
            </span>
          </span>
        </div>
      )}

      {/* Indicateurs principaux */}
      <div className="admin-grid admin-grid--4">
        <AdminStatCard
          title="Utilisateurs"
          value={u.total}
          icon={<Users className="size-5" />}
          iconColor="blue"
          label="Utilisateurs inscrits"
          badge={{ label: `${u.clients} clients`, variant: "info" }}
          link="/dashboard/admin/utilisateurs"
        />
        <AdminStatCard
          title="Vendeurs actifs"
          value={u.vendors}
          icon={<Store className="size-5" />}
          iconColor="orange"
          label={`${u.newVendorsPeriod} nouveaux ce mois`}
          badge={{ label: `${u.active} actifs`, variant: "success" }}
          link="/dashboard/admin/vendeurs"
        />
        <AdminStatCard
          title="Points de vente"
          value={p.total}
          icon={<MapPin className="size-5" />}
          iconColor="green"
          label={`${p.createdPeriod} créés ce mois`}
          badge={{ label: `${p.active} actifs`, variant: "info" }}
          link="/dashboard/admin/points-de-vente"
        />
        <AdminStatCard
          title="Disponibilités"
          value={d.total}
          icon={<Package className="size-5" />}
          iconColor="purple"
          label={`${d.publishedPeriod} publiées ce mois`}
          badge={{ label: `${d.active} actives`, variant: "info" }}
          link="/dashboard/admin/disponibilites"
        />
        <AdminStatCard
          title="Réservations"
          value={r.total}
          icon={<Calendar className="size-5" />}
          iconColor="red"
          label={`${r.month} ce mois`}
          badge={{
            variant: "warning",
            label: `${r.confirmed} confirmées • ${r.pending} en attente`,
          }}
          link="/dashboard/admin/reservations"
        />
        <AdminStatCard
          title="En attente de validation"
          value={r.pending}
          icon={<Clock className="size-5" />}
          iconColor="orange"
          label="Réservations à traiter"
          badge={{ label: "Requiert une action", variant: "warning" }}
          link="/dashboard/admin/reservations?status=pending"
        />
      </div>

      <Separator className="admin-separator" />

      {/* Activité récente + Graphiques */}
      <div className="admin-grid admin-grid--2">
        {/* Graphique réservations */}
        <AdminCard
          title="Réservations par jour"
          description="Évolution des réservations sur la période sélectionnée"
          icon={<Calendar className="size-5" />}
        >
          <div className="h-72 w-full">
            {stats.charts.reservationsByDay.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-muted-foreground">
                <Calendar className="size-12 mb-2 text-muted-foreground/30" />
                <p className="text-sm">Aucune réservation sur cette période</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.charts.reservationsByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} />
                  <YAxis tickFormatter={(v) => v.toLocaleString()} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#fff",
                      border: "1px solid #e5e5e5",
                      borderRadius: "8px",
                    }}
                    formatter={(value) => [
                      Number(value ?? 0).toLocaleString(),
                      "Réservations",
                    ]}
                  />
                  <Bar dataKey="count" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </AdminCard>

        {/* Graphique inscriptions */}
        <AdminCard
          title="Nouvelles inscriptions"
          description="Clients, vendeurs et collaborateurs sur la période"
          icon={<Users className="size-5" />}
        >
          <div className="h-72 w-full">
            {stats.charts.usersByDay.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-muted-foreground">
                <Users className="size-12 mb-2 text-muted-foreground/30" />
                <p className="text-sm">Aucune inscription sur cette période</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stats.charts.usersByDay}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} />
                  <YAxis tickFormatter={(v) => v.toLocaleString()} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#fff",
                      border: "1px solid #e5e5e5",
                      borderRadius: "8px",
                    }}
                    formatter={(value) => [
                      Number(value ?? 0).toLocaleString(),
                      "Inscriptions",
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="count"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 6, fill: "#3b82f6" }}
                    name="Inscriptions"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </AdminCard>
      </div>

      {/* Alerte réservations en attente */}
      {r.pending > 0 && (
        <AdminCard className="border-amber-200 bg-amber-50">
          <div className="flex items-start gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-amber-100 text-amber-600 shrink-0">
              <AlertCircle className="size-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-amber-800">
                {r.pending} réservation(s) en attente
              </h3>
              <p className="text-sm text-amber-700 mt-1">
                Des réservations client attendent votre validation.
              </p>
            </div>
            <Link href="/dashboard/admin/reservations?status=pending">
              <Button variant="outline" size="sm">
                Voir les en attente
              </Button>
            </Link>
          </div>
        </AdminCard>
      )}
    </div>
  );
}
