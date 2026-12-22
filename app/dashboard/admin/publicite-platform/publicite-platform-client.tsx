"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminPageHeader } from "@/app/_components/dashboard/admin";
import { cn } from "@/lib/utils";
import {
  BarChart2,
  Calendar,
  Loader2,
  MessageCircle,
  Pause,
  Plus,
  RefreshCw,
  TrendingUp,
  X,
  MapPin,
} from "lucide-react";
import { StatKpi } from "@/components/publicite/StatKpi";
import { CampagneCard } from "@/components/publicite/CampagneCard";
import { AD_SLOTS, getSlotInfo } from "@/lib/publicite-config";

export const dynamic = "force-dynamic";

interface AdminCampaign {
  id: string
  image: string | null
  mediaType: string
  linkUrl: string | null
  slotIds: string[]
  status: string
  mode: string
  priority: number
  displayOrder: number
  startAt: Date | null
  endAt: Date | null
  createdAt: Date
  updatedAt: Date
  impressions: number
  clicks: number
  ctr: number
}

interface FetchState {
  campaigns: AdminCampaign[] | null
  loading: boolean
  error: string | null
}

function emptyState(): FetchState {
  return { campaigns: null, loading: true, error: null }
}

export function PublicitePlatformClient() {
  const [state, setState] = useState<FetchState>(emptyState())
  const [refreshKey, setRefreshKey] = useState(0)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const cache = useRef(new Map<string, unknown>())

  const query = useMemo(() => {
    const params = new URLSearchParams()
    params.set("page", "1")
    params.set("pageSize", "100")
    return params.toString()
  }, [])

  useEffect(() => {
    const cacheKey = `/api/admin/publicite?${query}`
    const cached = cache.current.get(cacheKey)
    if (cached && refreshKey === 0) {
      const data = cached as { publicites: AdminCampaign[] }
      setState({
        campaigns: data.publicites ?? [],
        loading: false,
        error: null,
      })
      return
    }

    const controller = new AbortController()
    setState((current) => ({
      campaigns: current.campaigns,
      loading: true,
      error: null,
    }))

    fetch(`/api/admin/publicite?${query}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(
            payload?.error ?? `Erreur ${response.status} lors du chargement`
          )
        }
        const payload = (await response.json()) as {
          publicites: AdminCampaign[]
        }
        cache.current.set(cacheKey, payload)
        setState({
          campaigns: payload.publicites ?? [],
          loading: false,
          error: null,
        })
        setLastUpdated(new Date())
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState((current) => ({
          campaigns: current.campaigns,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "Impossible de charger les campagnes",
        }))
      })

    return () => controller.abort()
  }, [query, refreshKey])

  const refresh = useCallback(() => {
    cache.current.clear()
    setRefreshKey((value) => value + 1)
  }, [])

  if (state.loading && !state.campaigns) {
    return (
      <section className="p-6 space-y-8">
        <AdminPageHeader
          title="Annonces & Publicités"
          subtitle="Suivi des campagnes publicitaires sur tous les emplacements"
          icon={<BarChart2 className="size-5" />}
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled
              aria-label="Actualiser"
            >
              <Loader2 className="size-4 animate-spin" />
              <span className="ml-2 hidden sm:inline">Chargement…</span>
            </Button>
          }
        />
        <div className="h-64 flex items-center justify-center">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </div>
      </section>
    )
  }

  if (state.error) {
    return (
      <section className="p-6 space-y-8">
        <AdminPageHeader
          title="Annonces & Publicités"
          subtitle="Suivi des campagnes publicitaires sur tous les emplacements"
          icon={<BarChart2 className="size-5" />}
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refresh}
              disabled={state.loading}
              aria-label="Réessayer"
            >
              <RefreshCw className="size-4" />
              <span className="ml-2 hidden sm:inline">Réessayer</span>
            </Button>
          }
        />
        <div
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {state.error}
        </div>
      </section>
    )
  }

  const campaigns = state.campaigns ?? []

  // Agrégation par emplacement
  const slots = AD_SLOTS.map((slot) => {
    const targeting = campaigns.filter((campaign) =>
      campaign.slotIds.includes(slot.id)
    )
    return {
      slotId: slot.id,
      label: slot.label,
      description: slot.description,
      totalCampaigns: targeting.length,
      activeCampaigns: targeting.filter((c) => c.status === "active").length,
      scheduledCampaigns: targeting.filter((c) => c.status === "scheduled").length,
      suspendedCampaigns: targeting.filter((c) => c.status === "suspended").length,
      expiredCampaigns: targeting.filter((c) => c.status === "expired").length,
      draftCampaigns: targeting.filter((c) => c.status === "draft").length,
      campaigns: targeting,
    }
  })

  const totalImpressions = campaigns.reduce((sum, c) => sum + c.impressions, 0)
  const totalClicks = campaigns.reduce((sum, c) => sum + c.clicks, 0)

  const kpis = [
    {
      titre: "Campagnes totales",
      nombre: campaigns.length,
      icône: TrendingUp,
      couleur: "primary" as const,
    },
    {
      titre: "En cours",
      nombre: campaigns.filter((c) => c.status === "active").length,
      icône: Loader2,
      couleur: "success" as const,
    },
    {
      titre: "Programmées",
      nombre: campaigns.filter((c) => c.status === "scheduled").length,
      icône: Calendar,
      couleur: "info" as const,
    },
    {
      titre: "Suspendues",
      nombre: campaigns.filter((c) => c.status === "suspended").length,
      icône: Pause,
      couleur: "warning" as const,
    },
    {
      titre: "Terminées",
      nombre: campaigns.filter((c) => c.status === "expired").length,
      icône: X,
      couleur: "destructive" as const,
    },
    {
      titre: "Emplacements occupés",
      nombre: slots.filter((s) => s.totalCampaigns > 0).length,
      icône: MapPin,
      couleur: "primary" as const,
      description: `sur ${slots.length} emplacements`,
    },
  ]

  return (
    <section className="p-6 space-y-8">
      <AdminPageHeader
        title="Annonces & Publicités"
        subtitle="Suivi des campagnes publicitaires sur tous les emplacements"
        icon={<BarChart2 className="size-5" />}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={state.loading}
            aria-label="Actualiser"
          >
            <RefreshCw className={cn("size-4", state.loading && "animate-spin")} />
            <span className="ml-2 hidden sm:inline">Actualiser</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => (
          <StatKpi
            key={kpi.titre}
            titre={kpi.titre}
            nombre={kpi.nombre}
            icône={kpi.icône}
            couleur={kpi.couleur}
            description={kpi.description}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatKpi
          titre="Impressions cumulées"
          nombre={totalImpressions}
          icône={MessageCircle}
          couleur="info"
        />
        <StatKpi
          titre="Clics cumulés"
          nombre={totalClicks}
          icône={TrendingUp}
          couleur="success"
          description={
            totalImpressions > 0
              ? `CTR ${((totalClicks / totalImpressions) * 100).toFixed(2)} %`
              : "CTR 0 %"
          }
        />
      </div>

      <div>
        <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              Campagnes par emplacement
            </h2>
            <p className="text-sm text-muted-foreground">
              Répartition des campagnes sur chaque emplacement publicitaire
              (tous statuts).
            </p>
          </div>
          <a
            href="/dashboard/admin/publicite-platform/campagnes"
            className="text-sm font-medium text-primary hover:underline"
          >
            Gérer les campagnes
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {slots.map((slot) => (
            <CampagneCard
              key={slot.slotId}
              slotId={slot.slotId}
              slotLabel={slot.label}
              slotDescription={slot.description}
              publicites={slot.campaigns}
              taille="compact"
            />
          ))}
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
        {lastUpdated ? (
          <span>
            Actualisé à {lastUpdated.toLocaleTimeString("fr-FR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        ) : (
          <span>Chargement…</span>
        )}
      </div>
    </section>
  )
}
