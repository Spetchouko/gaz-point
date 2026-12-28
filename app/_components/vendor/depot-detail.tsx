"use client"

import { useState } from "react"
import Link from "next/link"
import {
  CalendarDays,
  Package,
  Phone,
  RotateCcw,
  Store,
  Truck,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  VendorNotice,
  VendorPageHeader,
  VendorSectionCard,
} from "@/app/_components/vendor/vendor-ui"
import { VendorRatingDisplay } from "@/app/_components/star-rating"
import { cn } from "@/lib/utils"
import type { VendorDepotDto } from "@/lib/vendor-dashboard"
import {
  getActiveDepotInfoServices,
  type DepotInfoServiceKey,
} from "@/lib/depot-info-services"
import { DepotDeleteDialog } from "./depot-delete-dialog"

const LIST_HREF = "/dashboard/depot/points"
const AVAILABILITIES_HREF = "/dashboard/depot/disponibilites-enregistrees"

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "UTC",
})

function formatDate(value: string | null | undefined): string {
  if (!value) return "\u2014"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "\u2014" : `${dateFormatter.format(date)} UTC`
}

function formatFee(fee: number | null | undefined): string {
  if (fee == null) return "Non renseigné"
  return `${fee.toLocaleString("fr-FR")} FCFA`
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border/60 py-2 last:border-0 sm:flex-row sm:items-start sm:gap-4">
      <dt className="w-full shrink-0 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:w-40">
        {label}
      </dt>
      <dd className="min-w-0 text-sm text-foreground">{children}</dd>
    </div>
  )
}

function BadgeList({ label, values }: { label: string; values: string[] }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      {values.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune valeur enregistr\u00E9e.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {values.map((value) => (
            <span
              key={value}
              className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
            >
              {value}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Carte d'un service officiel réellement activé pour ce point de vente.
 * Les services désactivés ne sont jamais rendus ici (voir
 * `getActiveDepotInfoServices`) : leur configuration reste en base sans
 * être présentée comme disponible.
 */
function ServiceCard({
  title,
  fee,
  description,
  details,
  tarifs,
  icon: Icon,
}: {
  title: string
  fee?: number | null
  description?: string | null
  details?: string[]
  tarifs?: { brand: string; format: string; price: number }[]
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Icon className="size-4 text-muted-foreground" aria-hidden />
          <p className="font-medium text-foreground">{title}</p>
        </div>
        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600">
          Activé
        </span>
      </div>
      <div className="mt-3 space-y-2 text-sm text-muted-foreground">
        {fee !== undefined && <p>Frais : {formatFee(fee)}</p>}
        {description && <p className="break-words">{description}</p>}
        {tarifs && tarifs.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide">
              Tarifs
            </p>
            {tarifs.map((t) => (
              <p key={`${t.brand}-${t.format}`} className="flex justify-between gap-3 text-xs">
                <span className="min-w-0 break-words">
                  {t.brand} — {t.format}
                </span>
                <span className="shrink-0 font-medium">
                  {t.price.toLocaleString("fr-FR")} FCFA
                </span>
              </p>
            ))}
          </div>
        )}
        {details && details.length > 0 && (
          <p className="flex flex-wrap gap-1">
            {details.map((detail) => (
              <span
                key={detail}
                className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-xs"
              >
                {detail}
              </span>
            ))}
          </p>
        )}
      </div>
    </div>
  )
}

const SERVICE_ICON_BY_KEY: Record<
  DepotInfoServiceKey,
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  delivery: Truck,
  exchangeConsigne: RotateCcw,
  gasSaleComplete: Package,
}

export function DepotDetail({
  depot,
  availabilityCount,
  updated = false,
}: {
  depot: VendorDepotDto
  availabilityCount: number
  updated?: boolean
}) {
  const editHref = `${LIST_HREF}/${depot.id}/modifier`
  const [deleteOpen, setDeleteOpen] = useState(false)

  // Seuls les services officiellement activés pour ce point de vente sont
  // présentés : l'ancien service générique de consigne et les services
  // désactivés n'apparaissent jamais ici.
  const infoServices = getActiveDepotInfoServices(depot)

  const handleDeleteSuccess = () => {
    // Redirection vers la liste des points de vente
    window.location.href = LIST_HREF
  }

  return (
    <>
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <VendorPageHeader
            title={depot.name}
            description={`${depot.district} \u00B7 ${depot.address}`}
          />
          <VendorRatingDisplay average={depot.ratingAverage} count={depot.ratingCount} />
        </div>
        {/* Les boutons retour haut/bas sont fournis par le shell du dashboard
            (DashboardPageBackNav), généralisés depuis cette fiche. */}

        {updated && (
          <div role="status" aria-live="polite">
            <VendorNotice tone="success">
              Les modifications de ce point de vente sont enregistrées.
            </VendorNotice>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-3">
          <VendorSectionCard
            title="Informations du point de vente"
            description="Données enregistrées pour cet établissement."
            className="lg:col-span-2"
            contentClassName="p-4"
          >
            <div className="mb-4">
              <Button
                size="sm"
                render={<Link prefetch={false} href={editHref} />}
                className="w-full sm:w-auto"
              >
                Modifier le point de vente
              </Button>
            </div>
            <dl>
              <InfoRow label="Nom">{depot.name}</InfoRow>
              <InfoRow label="Quartier / ville">{depot.district}</InfoRow>
              <InfoRow label="Adresse">{depot.address}</InfoRow>
              <InfoRow label="Téléphone">
                {depot.phone ? (
                  <a href={`tel:${depot.phone.replace(/\D/g, "")}`} className="inline-flex items-center gap-2 hover:underline">
                    <Phone className="size-4 text-muted-foreground" aria-hidden />
                    {depot.phone}
                  </a>
                ) : (
                  <span className="text-muted-foreground">Non renseigné</span>
                )}
              </InfoRow>
              <InfoRow label="Statut">
                <span
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-2 py-0.5 text-xs font-medium",
                    depot.isActive
                      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600"
                      : "border-border bg-muted text-muted-foreground"
                  )}
                >
                  <Store className="size-3.5" aria-hidden />
                  {depot.isActive ? "Actif" : "Inactif"}
                </span>
              </InfoRow>
              <InfoRow label="Référence">
                <span className="font-mono text-xs text-muted-foreground">{depot.id}</span>
              </InfoRow>
              <InfoRow label="Créé le">{formatDate(depot.createdAt)}</InfoRow>
              <InfoRow label="Mis à jour le">{formatDate(depot.updatedAt)}</InfoRow>
            </dl>
          </VendorSectionCard>

          <VendorSectionCard
            title="Disponibilités"
            description="Références rattachées à ce point précis."
            contentClassName="p-4"
          >
            <div className="flex flex-col items-start gap-4">
              <div>
                <p className="text-3xl font-semibold tabular-nums text-foreground">
                  {availabilityCount}
                </p>
                <p className="text-xs text-muted-foreground">
                  disponibilité{availabilityCount > 1 ? "s" : ""} enregistrée{availabilityCount > 1 ? "s" : ""}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                render={<Link prefetch={false} href={AVAILABILITIES_HREF} />}
              >
                <Package className="size-4 mr-2" aria-hidden />
                Voir les disponibilités
              </Button>
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <CalendarDays className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                Les disponibilités restent associées à ce point de vente.
              </p>
            </div>
          </VendorSectionCard>
        </div>

        <VendorSectionCard
          title="Catalogue bouteilles"
          description="Marques et grammages proposés par cet établissement."
          contentClassName="p-4"
        >
          <div className="grid gap-6 sm:grid-cols-2">
            <BadgeList label="Marques" values={depot.brands} />
            <BadgeList label="Formats" values={depot.formats} />
          </div>
        </VendorSectionCard>

        <VendorSectionCard
          title="Services proposés"
          description="Configuration commerciale de ce point de vente."
          contentClassName="p-4"
        >
          {infoServices.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {infoServices.map((service) => (
                <ServiceCard
                  key={service.key}
                  title={service.title}
                  icon={SERVICE_ICON_BY_KEY[service.key]}
                  fee={service.fee}
                  description={service.description}
                  details={service.details}
                  tarifs={service.tarifs}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Aucun service n&apos;est activé pour ce point de vente.
            </p>
          )}
        </VendorSectionCard>

        {/* Zone de danger : suppression isolée en bas du formulaire */}
        <VendorSectionCard
          title="Zone de danger"
          description="Les actions de cette section sont irréversibles."
          className="border-destructive/20 bg-destructive/5"
          contentClassName="p-4"
        >
          <div className="mb-4">
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setDeleteOpen(true)}
              className="w-full sm:w-auto"
            >
              <Trash2 className="size-4 mr-1.5" aria-hidden />
              Supprimer le point de vente
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            La suppression d’un point de vente est définitive. Les données
            associées (services, disponibilités, notations) seront également
            supprimées.
          </p>
        </VendorSectionCard>

      </div>

      {/* Confirmation de suppression - composant réutilisable */}
      <DepotDeleteDialog
        depot={depot}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onSuccess={handleDeleteSuccess}
      />
    </>
  )
}