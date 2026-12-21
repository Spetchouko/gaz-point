"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  ChevronRight,
  CreditCard,
  MapPin,
  Package,
  Plus,
  Power,
  Settings,
  Star,
  Store,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import type { VendorDepotDto, VendorOverviewData } from "@/lib/vendor-dashboard"
import {
  VendorEmptyState,
  VendorPageHeader,
  VendorSectionCard,
  VendorStatusBadge,
} from "@/app/_components/vendor/vendor-ui"
import { AverageRating, RatingBadge } from "@/app/_components/star-rating"
import { cn } from "@/lib/utils"
import type { VendorSubscriptionDisplay } from "@/lib/vendor-subscription-display"
import { DashboardAdSlot } from "@/app/_components/publicite/DashboardAdSlot";

const RESERVATION_LABELS: Record<string, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  collected: "Récupérée",
  terminee: "Terminée",
  cancelled: "Annulée",
  expired: "Expirée",
}

// Helper to format numbers with non-breaking space for thousands
function formatNumber(num: number): string {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")
}

// NEW: Depot card for grid display in overview
function DepotGridCard({
  depot,
  isMain,
}: {
  depot: VendorDepotDto
  isMain?: boolean
}) {
  return (
    <Link
      key={depot.id}
      href={`/dashboard/depot/points/${depot.id}`}
      prefetch={false}
      className={cn(
        "block p-3 rounded-lg border bg-card transition-all duration-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        isMain ? "border-primary/30 bg-primary/5 ring-1 ring-primary/20" : "border-border hover:border-primary/30",
        !depot.isActive && "opacity-60 border-destructive/30 bg-destructive/5"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg",
              depot.isActive ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
            )}
          >
            <Store className="size-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h4 className="font-semibold text-foreground truncate">{depot.name}</h4>
              {isMain && (
                <span className="rounded-full bg-primary/10 text-primary text-[10px] font-medium px-1.5 py-0.5">
                  Principal
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate flex items-center gap-1">
              <MapPin className="size-3" aria-hidden />
              {depot.district}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className={cn("flex items-center gap-1 text-[10px] font-medium", depot.isActive ? "text-success" : "text-destructive")}>
            <Power className="size-2.5" aria-hidden />
            {depot.isActive ? "Actif" : "Inactif"}
          </span>
        </div>
      </div>
      <div className="mt-2 space-y-1.5 text-xs">
        {depot.ratingAverage !== null && depot.ratingCount > 0 && (
          <div className="flex items-center gap-2">
            <Star className="size-3.5 text-green-500" aria-hidden />
            <span className="text-sm font-medium text-green-600">
              {((depot.ratingAverage / 100).toFixed(1)).replace('.', ',')}/5 ({depot.ratingCount} avis)
            </span>
          </div>
        )}
        <p className="text-muted-foreground line-clamp-1">{depot.address}</p>
        {depot.phone && (
          <p className="text-muted-foreground flex items-center gap-1">
            📞 {depot.phone}
          </p>
        )}
        <div className="flex flex-wrap gap-1">
          {depot.brands.slice(0, 3).map((brand) => (
            <span
              key={brand}
              className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-medium"
            >
              {brand}
            </span>
          ))}
          {depot.brands.length > 3 && (
            <span className="rounded-full bg-muted text-muted-foreground px-2 py-0.5 text-[10px]">
              +{depot.brands.length - 3}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {depot.formats.slice(0, 3).map((format) => (
            <span
              key={format}
              className="rounded-full bg-secondary/10 text-secondary px-2 py-0.5 text-[10px] font-medium"
            >
              {format}
            </span>
          ))}
          {depot.formats.length > 3 && (
            <span className="rounded-full bg-muted text-muted-foreground px-2 py-0.5 text-[10px]">
              +{depot.formats.length - 3}
            </span>
          )}
        </div>
      </div>
    </Link>
  )
}

export function VendorOverview({
  data,
  error,
  subscriptionDisplay,
}: {
  data: VendorOverviewData
  error?: string | null
  subscriptionDisplay?: VendorSubscriptionDisplay | null
}) {
  const { depot, stats, activities, hasAnyData, loadErrors } = data
  const router = useRouter()
  const errorMessages = [error, ...(loadErrors ?? [])].filter(
    (message): message is string => Boolean(message)
  )

  const quickActions = [
    {
      href: "/dashboard/depot/points",
      label: depot ? "Gérer mes points de vente" : "Créer mon point de vente",
      description: depot
        ? `${stats.depotCount} établissement${stats.depotCount > 1 ? "s" : ""} enregistré${stats.depotCount > 1 ? "s" : ""}`
        : "Renseigner votre premier point de vente",
      icon: Store,
    },
    {
      href: "/dashboard/depot/disponibilites",
      label: "Mes disponibilités",
      description: depot ? "Mettre à jour vos stocks" : "Disponible après création du dépôt",
      icon: Package,
    },
    {
      href: "/dashboard/depot/reservations",
      label: "Mes réservations",
      description: "Traiter et vérifier les retraits",
      icon: Calendar,
    },
    {
      href: "/dashboard/vendeur/parametres",
      label: "Mes paramètres",
      description: "Configurer votre compte vendeur",
      icon: Settings,
    },
  ]

  return (
    <div className="space-y-4">
      {errorMessages.length > 0 && (
        <div
          className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 shadow-sm"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-destructive">
                Certaines données n&apos;ont pas pu être chargées
              </h2>
              <ul className="mt-1 space-y-0.5 text-sm text-destructive/80">
                {errorMessages.map((message, index) => (
                  <li key={`${message}-${index}`}>{message}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Les données affichées peuvent être incomplètes.
            </p>
            <Button size="sm" variant="outline" onClick={() => router.refresh()}>
              Réessayer
            </Button>
          </div>
        </div>
      )}
      <VendorPageHeader
        title="Vue d'ensemble"
        description={
          depot
            ? `${depot.name} · ${depot.district}`
            : "Bienvenue dans votre espace vendeur GazPoints"
        }
        actions={
          <Button
            size="sm"
            render={
              <Link prefetch={false} href="/dashboard/depot/disponibilites">
                <Plus className="size-4" aria-hidden />
                Ajouter une disponibilité
              </Link>
            }
          />
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            label: "Points de vente",
            value: stats.depotCount,
            icon: Store,
            href: "/dashboard/depot/points",
          },
          {
            label: "Disponibilités actives",
            value: stats.activeAvailabilityCount,
            icon: Package,
            href: "/dashboard/depot/disponibilites",
          },
          {
            label: "Réservations reçues",
            value: stats.reservationCount,
            icon: Calendar,
            href: "/dashboard/depot/reservations",
          },
        ].map((stat) => {
          const Icon = stat.icon
          return (
            <Link
              prefetch={false}
              key={stat.label}
              href={stat.href}
              className="group relative flex items-center justify-between overflow-hidden rounded-lg border border-border bg-card p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md hover:border-primary/40 active:translate-y-0 active:shadow-sm active:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
              onMouseEnter={(e) => {
                const link = e.currentTarget as HTMLElement
                link.style.transform = "translateY(-2px) scale(1.02)"
              }}
              onMouseLeave={(e) => {
                const link = e.currentTarget as HTMLElement
                link.style.transform = ""
              }}
            >
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 origin-left scale-x-0 bg-primary/[0.08] transition-transform duration-300 ease-out group-hover:scale-x-100 group-active:scale-x-100"
              />
              <div className="relative z-10 min-w-0">
                <p className="text-xs font-medium text-muted-foreground transition-colors duration-300 group-hover:text-foreground/80 group-active:text-foreground/80">
                  {stat.label}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {formatNumber(stat.value)}
                </p>
              </div>
              <span className="relative z-10 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-all duration-300 hover:bg-primary/20 hover:text-primary-foreground hover:scale-105 group-active:bg-primary group-active:text-primary-foreground group-active:scale-105">
                <Icon className="size-4" aria-hidden />
              </span>
            </Link>
          )
        })}
      </div>

      {/* Section: Mes points de vente */}
      <div className="grid gap-4">
        <VendorSectionCard
          title="Mes points de vente"
          description="Vos dépôts associés à votre compte vendeur"
          className="lg:col-span-1"
          contentClassName="p-4"
        >
          {stats.depotCount > 0 && data.allDepots && data.allDepots.length > 0 ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.allDepots.map((d, idx) => (
                  <DepotGridCard key={d.id} depot={d} isMain={idx === 0} />
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between">
                <p className="text-xs text-primary/80">
                  Total : {stats.depotCount} dépôt{stats.depotCount !== 1 ? "s" : ""}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  render={<Link prefetch={false} href="/dashboard/depot/points">
                    <ChevronRight className="size-3.5 mr-1" aria-hidden />
                    Gérer tous les dépôts
                  </Link>}
                />
              </div>
            </>
          ) : (
            // No depot yet - show "Add depot" button
            <div className="text-center py-8">
              <Button
                size="lg"
                className="w-full"
                render={<Link prefetch={false} href="/dashboard/depot/points/nouveau">
                  <Plus className="size-4 mr-2" aria-hidden />
                  Créer mon premier point de vente
                </Link>}
              />
            </div>
          )}
        </VendorSectionCard>
      </div>

      {/* Indicateurs résumés */}
      <VendorSectionCard
        title="Résumé activité"
        description="Vue rapide de l'activité de vos dépôts"
        className="lg:col-span-1 my-4"
        contentClassName="p-4"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Dépôts actifs
            </span>
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {stats.depotCount}
            </span>
          </div>
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Disponibilités actives
            </span>
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {formatNumber(stats.activeAvailabilityCount)}
            </span>
          </div>
          <div className="flex items-start justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Réservations reçues
            </span>
            <span className="text-2xl font-semibold tabular-nums text-foreground">
              {formatNumber(stats.reservationCount)}
            </span>
          </div>
        </div>
      </VendorSectionCard>

      {/* Emplacement publicitaire vendeur (GP-VENDOR-01) — discret, secondaire */}
      <DashboardAdSlot slotId="GP-VENDOR-01" className="w-full" />

      {/* Subscription CTA - Affiché quand le vendeur n'a pas d'accès actif */}
      {(subscriptionDisplay && !subscriptionDisplay.hasAccess) && (
        <VendorSectionCard
          title="Accès au dashboard vendeur"
          description="Souscrivez un abonnement pour débloquer toutes les fonctionnalités"
          className="my-4"
          contentClassName="p-4"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-lg bg-primary/5 border border-primary/10">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <CreditCard className="size-6" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-foreground">Abonnement vendeur GazPoints</h4>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Accédez à votre tableau de bord complet : gestion des points de vente, disponibilités, réservations, statistiques et plus encore.
                </p>
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <li className="flex items-center gap-1"><span className="text-success">✓</span> Création et gestion de points de vente</li>
                  <li className="flex items-center gap-1"><span className="text-success">✓</span> Publication de disponibilités (gaz, marques, formats)</li>
                  <li className="flex items-center gap-1"><span className="text-success">✓</span> Réception et gestion des réservations</li>
                  <li className="flex items-center gap-1"><span className="text-success">✓</span> Statistiques de visibilité de vos annonces</li>
                  <li className="flex items-center gap-1"><span className="text-success">✓</span> Badge vendeur certifié sur la plateforme</li>
                </ul>
              </div>
            </div>

            <div className="rounded-lg bg-muted/30 p-4 border border-border/50">
              <div className="grid gap-2 sm:grid-cols-3 text-sm text-center">
                <div className="rounded-lg bg-background p-3">
                  <p className="text-muted-foreground">Tarif mensuel</p>
                  <p className="font-bold text-foreground">5 000 FCFA</p>
                </div>
                <div className="rounded-lg bg-background p-3">
                  <p className="text-muted-foreground">Durée</p>
                  <p className="font-bold text-foreground">30 jours</p>
                </div>
                <div className="rounded-lg bg-background p-3">
                  <p className="text-muted-foreground">Paiement</p>
                  <p className="font-bold text-foreground">Mobile Money</p>
                </div>
              </div>
            </div>

            <Link href="/dashboard/vendeur/abonnement" className="block">
              <Button className="w-full h-11 gap-2" size="lg">
                <CreditCard className="size-4" />
                {subscriptionDisplay.kind === "manual_pending" ? "Paiement en attente de validation" :
                 subscriptionDisplay.kind === "manual_rejected" ? "Refaire une demande" :
                 "Souscrire un abonnement"}
              </Button>
            </Link>

            {subscriptionDisplay.kind === "manual_pending" && (
              <p className="text-xs text-center text-amber-700 bg-amber-50 p-2 rounded">
                Votre paiement est en cours de validation par notre équipe. Le dashboard sera activé dès validation.
              </p>
            )}
            {subscriptionDisplay.kind === "manual_rejected" && (
              <p className="text-xs text-center text-destructive/80 bg-destructive/5 p-2 rounded">
                Votre précédente demande a été refusée. Vous pouvez soumettre une nouvelle demande.
              </p>
            )}
            {subscriptionDisplay.kind === "promo_expired" && (
              <p className="text-xs text-center text-muted-foreground">
                Votre accès promotionnel a expiré. Souscrivez un abonnement pour continuer.
              </p>
            )}
            {subscriptionDisplay.kind === "paid_expired" && (
              <p className="text-xs text-center text-muted-foreground">
                Votre abonnement a expiré. Renouvelez-le pour retrouver l&apos;accès à votre dashboard.
              </p>
            )}
          </div>
        </VendorSectionCard>
      )}

      {!hasAnyData && (
        <VendorSectionCard
          title="Bienvenue chez GazPoints"
          description="Votre espace vendeur est prêt. Commencez par créer votre point devente."
        >
          <VendorEmptyState
            icon={Store}
            title="Aucune donnée pour le moment"
            description="Créez votre dépôt, puis publiez vos disponibilités pour recevoir vos premières réservations."
            actions={
              <>
                <Button
                  size="sm"
                  render={<Link prefetch={false} href="/dashboard/depot/points/nouveau">Créer mon point de vente</Link>}
                />
                <Button
                  size="sm"
                  variant="outline"
                  render={
                    <Link prefetch={false} href="/dashboard/depot/disponibilites">
                      Voir mes disponibilités
                    </Link>
                  }
                />
              </>
            }
          />
        </VendorSectionCard>
      )}
    </div>
  )
}