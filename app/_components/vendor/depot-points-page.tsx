"use client"

import Link from "next/link"
import {
  ChevronRight,
  MapPin,
  Package,
  Phone,
  Plus,
  Store,
  Truck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  VendorEmptyState,
  VendorNotice,
  VendorPageHeader,
  VendorSectionCard,
} from "@/app/_components/vendor/vendor-ui"
import { cn } from "@/lib/utils"
import type { VendorDepotDto } from "@/lib/vendor-dashboard"

export const CREATE_HREF = "/dashboard/depot/points/nouveau"
export const LIST_HREF = "/dashboard/depot/points"

export function DepotPointsPage({
  initialDepots,
  created = false,
}: {
  initialDepots: VendorDepotDto[]
  created?: boolean
}) {
  return (
    <div className="space-y-5">
      <VendorPageHeader
        title="Mes points de vente"
        description="Créez, consultez et modifiez chacun de vos établissements de façon indépendante."
        actions={
          <Button
            size="sm"
            render={<Link prefetch={false} href={CREATE_HREF} />}
          >
            <Plus className="size-4 mr-2" aria-hidden />
            Nouveau point de vente
          </Button>
        }
      />

      {created && (
        <div role="status" aria-live="polite">
          <VendorNotice tone="success">
            Le nouveau point de vente est enregistré et apparaît dans vos établissements.
          </VendorNotice>
        </div>
      )}

      <VendorSectionCard
        title="Actions de gestion"
        description="Ajoutez un établissement supplémentaire sans toucher aux existants."
        contentClassName="p-4"
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Link href={CREATE_HREF} prefetch={false} className="group block h-full">
            <Card className="flex h-full min-h-44 flex-col justify-between border-2 border-dashed border-primary/30 bg-primary/5 p-5 text-center transition-colors group-hover:border-primary/60 group-hover:bg-primary/10 group-focus-visible:border-primary">
              <div className="flex flex-col items-center gap-2">
                <span className="flex size-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Plus className="size-6" aria-hidden />
                </span>
                <span className="font-semibold text-foreground">Nouveau point de vente</span>
                <span className="text-xs text-muted-foreground">
                  Ajouter un établissement indépendant
                </span>
              </div>
              <span className="mt-4 inline-flex items-center justify-center gap-1 text-xs font-medium text-primary">
                Créer maintenant
                <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Card>
          </Link>
        </div>
      </VendorSectionCard>

      <VendorSectionCard
        title="Mes établissements enregistrés"
        description={`${initialDepots.length} ${initialDepots.length > 1 ? "établissements" : "établissement"} rattaché${initialDepots.length > 1 ? "s" : ""} à votre compte.`}
        contentClassName="p-0"
      >
        {initialDepots.length === 0 ? (
          <VendorEmptyState
            icon={Store}
            title="Aucun point de vente"
            description="Créez votre premier établissement pour commencer à publier vos disponibilités."
            actions={
              <Button
                size="sm"
                render={<Link prefetch={false} href={CREATE_HREF} />}
              >
                Créer mon premier point de vente
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {initialDepots.map((depot) => (
              <DepotCard key={depot.id} depot={depot} />
            ))}
          </div>
        )}
      </VendorSectionCard>
    </div>
  )
}

function DepotCard({ depot }: { depot: VendorDepotDto }) {
  const detailHref = `${LIST_HREF}/${depot.id}`

  return (
    <Card className="group relative overflow-hidden border-border shadow-sm transition hover:border-primary/50 hover:shadow-md focus-within:border-primary/50">
      <Link
        href={detailHref}
        prefetch={false}
        className="absolute inset-0 z-0"
        aria-label={`Voir le détail de ${depot.name}`}
      >
        <span className="sr-only">Voir le détail de {depot.name}</span>
      </Link>

      <CardContent className="pointer-events-none relative z-10 flex h-full flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Store className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="truncate font-semibold text-foreground">{depot.name}</p>
              <ChevronRight
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </div>
            <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
              <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="line-clamp-2">{depot.district}</span>
            </p>
          </div>
        </div>

        <p className="line-clamp-2 text-xs text-muted-foreground">{depot.address}</p>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-xs font-medium",
              depot.isActive
                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600"
                : "border-border bg-muted text-muted-foreground"
            )}
          >
            {depot.isActive ? "Actif" : "Inactif"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground">
            <Package className="size-3" aria-hidden />
            {depot.brands.length} marque{depot.brands.length > 1 ? "s" : ""}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground">
            {depot.formats.length} format{depot.formats.length > 1 ? "s" : ""}
          </span>
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {depot.deliveryEnabled && (
            <span className="inline-flex items-center gap-1">
              <Truck className="size-3" aria-hidden />
              Livraison
            </span>
          )}
          {depot.exchangeEnabled && <span>Échange</span>}
          {depot.gasSaleEnabled && <span>Vente de gaz</span>}
          {!depot.deliveryEnabled && !depot.exchangeEnabled && !depot.gasSaleEnabled && (
            <span>Aucun service activé</span>
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
          <span className="pointer-events-auto">
            <Button
              variant="outline"
              size="sm"
              render={<Link prefetch={false} href={`${detailHref}/modifier`} />}
            >
              Modifier
            </Button>
          </span>
          {depot.phone && (
            <span className="pointer-events-auto">
              <Button
                variant="ghost"
                size="sm"
                render={
                  <a href={`tel:${depot.phone.replace(/[^\d+]/g, "")}`} />
                }
              >
                <Phone className="size-4" aria-hidden />
                Appeler
              </Button>
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
