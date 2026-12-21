import Link from "next/link"
import { Button } from "@/components/ui/button"
import { StatKpi } from "@/components/publicite/StatKpi"
import { CampagneCard } from "@/components/publicite/CampagneCard"
import { getAdminCampaigns, aggregateSlots } from "@/lib/publicite-admin"
import {
  TrendingUp,
  Loader2,
  Calendar,
  Pause,
  X,
  MapPin,
  Plus,
  MessageCircle,
} from "lucide-react"

export const dynamic = "force-dynamic"

export default async function PublicitePlatformHome() {
  let campaigns: Awaited<ReturnType<typeof getAdminCampaigns>> = []
  let loadError: string | null = null
  try {
    campaigns = await getAdminCampaigns()
  } catch (err) {
    console.error("[publicite-platform] Erreur chargement:", err)
    loadError =
      "Impossible de charger les campagnes pour le moment. Vérifiez la connexion à la base de données."
  }

  const slots = aggregateSlots(campaigns)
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-foreground">
            Vue d&apos;ensemble
          </h1>
          <p className="text-sm text-muted-foreground">
            Suivi des campagnes publicitaires sur tous les emplacements
          </p>
        </div>
        <Button
          render={
            <Link href="/dashboard/admin/publicite-platform/campagnes/nouvelle" />
          }
          nativeButton={false}
        >
          <Plus className="size-4" aria-hidden />
          Nouvelle campagne
        </Button>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {loadError}
        </div>
      ) : null}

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
              Répartition en temps réel des campagnes sur chaque emplacement
              publicitaire (tous statuts).
            </p>
          </div>
          <Link
            href="/dashboard/admin/publicite-platform/campagnes"
            className="text-sm font-medium text-primary hover:underline"
          >
            Gérer les campagnes
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {slots.map((slot) => (
            <CampagneCard
              key={slot.slotId}
              slotId={slot.slotId}
              slotLabel={slot.label}
              slotDescription={slot.description}
              publicites={campaigns.filter((c) =>
                c.slotIds.includes(slot.slotId)
              )}
              taille="compact"
            />
          ))}
        </div>
      </div>
    </section>
  )
}
