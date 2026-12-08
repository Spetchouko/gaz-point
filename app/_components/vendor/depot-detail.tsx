"use client"

import Link from "next/link"
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Package,
  Phone,
  RefreshCcw,
  Star,
  Store,
  Truck,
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
  if (fee == null) return "Non renseign\u00E9"
  return `${fee} FCFA`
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

function ServiceCard({
  title,
  active,
  fee,
  details,
  tarifs,
  icon: Icon,
}: {
  title: string
  active: boolean
  fee?: number | null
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
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs font-medium",
            active
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600"
              : "border-border bg-muted text-muted-foreground"
          )}
        >
          {active ? "Activ\u00E9" : "D\u00E9sactiv\u00E9"}
        </span>
      </div>
      {active && (
        <div className="mt-3 space-y-2 text-sm text-muted-foreground">
          {fee !== undefined && <p>Frais : {formatFee(fee)}</p>}
          {tarifs && tarifs.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide">
                Tarifs
              </p>
              {tarifs.map((t) => (
                <p
                  key={`${t.brand}-${t.format}`}
                  className="text-xs flex justify-between"
                >
                  <span>{t.brand} — {t.format}</span>
                  <span className="font-medium">{t.price} FCFA</span>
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
      )}
    </div>
  )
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

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <VendorPageHeader
          title={depot.name}
          description={`${depot.district} \u00B7 ${depot.address}`}
        />
        <VendorRatingDisplay average={depot.ratingAverage} count={depot.ratingCount} />
      </div>
      <Button
        variant="outline"
        size="sm"
        render={<Link prefetch={false} href={LIST_HREF} />}
      >
        <ArrowLeft className="size-4 mr-2" aria-hidden />
        Retour \u00E0 la liste
      </Button>

      {updated && (
        <div role="status" aria-live="polite">
          <VendorNotice tone="success">
            Les modifications de ce point de vente sont enregistr\u00E9es.
          </VendorNotice>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <VendorSectionCard
          title="Informations du point de vente"
          description="Donn\u00E9es enregistr\u00E9es pour cet \u00E9tablissement."
          className="lg:col-span-2"
          contentClassName="p-4"
          actions={
            <Button
              size="sm"
              render={<Link prefetch={false} href={editHref} />}
            >
              Modifier le point de vente
            </Button>
          }
        >
          <dl>
            <InfoRow label="Nom">{depot.name}</InfoRow>
            <InfoRow label="Quartier / ville">{depot.district}</InfoRow>
            <InfoRow label="Adresse">{depot.address}</InfoRow>
            <InfoRow label="T\u00E9l\u00E9phone">
              {depot.phone ? (
                <a href={`tel:${depot.phone.replace(/\D/g, "")}`} className="inline-flex items-center gap-2 hover:underline">
                  <Phone className="size-4 text-muted-foreground" aria-hidden />
                  {depot.phone}
                </a>
              ) : (
                <span className="text-muted-foreground">Non renseign\u00E9</span>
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
            <InfoRow label="R\u00E9f\u00E9rence">
              <span className="font-mono text-xs text-muted-foreground">{depot.id}</span>
            </InfoRow>
            <InfoRow label="Cr\u00E9\u00E9 le">{formatDate(depot.createdAt)}</InfoRow>
            <InfoRow label="Mis \u00E0 jour le">{formatDate(depot.updatedAt)}</InfoRow>
          </dl>
        </VendorSectionCard>

        <VendorSectionCard
          title="Disponibilit\u00E9s"
          description="R\u00E9f\u00E9rences rattach\u00E9es \u00E0 ce point pr\u00E9cis."
          contentClassName="p-4"
        >
          <div className="flex flex-col items-start gap-4">
            <div>
              <p className="text-3xl font-semibold tabular-nums text-foreground">
                {availabilityCount}
              </p>
              <p className="text-xs text-muted-foreground">
                disponibilit\u00E9{availabilityCount > 1 ? "s" : ""} enregistr\u00E9e{availabilityCount > 1 ? "s" : ""}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              render={<Link prefetch={false} href={AVAILABILITIES_HREF} />}
            >
              <Package className="size-4 mr-2" aria-hidden />
              Voir les disponibilit\u00E9s
            </Button>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <CalendarDays className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Les disponibilit\u00E9s restent associ\u00E9es \u00E0 ce point de vente.
            </p>
          </div>
        </VendorSectionCard>
      </div>

      <VendorSectionCard
        title="Catalogue bouteilles"
        description="Marques et grammages propos\u00E9s par cet \u00E9tablissement."
        contentClassName="p-4"
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <BadgeList label="Marques" values={depot.brands} />
          <BadgeList label="Formats" values={depot.formats} />
        </div>
      </VendorSectionCard>

      <VendorSectionCard
        title="Services propos\u00E9s"
        description="Configuration commerciale de ce point de vente."
        contentClassName="p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <ServiceCard
            title="Livraison"
            icon={Truck}
            active={depot.deliveryEnabled}
            fee={depot.deliveryFee}
          />
          <ServiceCard
            title="\u00C9change"
            icon={RefreshCcw}
            active={depot.exchangeEnabled}
            fee={depot.exchangeFee}
            details={[...depot.exchangeBrands, ...depot.exchangeFormats]}
          />
          <ServiceCard
            title="Vente de gaz"
            icon={Package}
            active={depot.gasSaleEnabled}
            tarifs={depot.gasSaleTarifs}
          />
          <ServiceCard
            title="Consigne"
            icon={RefreshCcw}
            active={depot.consigneEnabled}
            tarifs={depot.consigneTarifs}
          />
        </div>
        {!depot.deliveryEnabled && !depot.exchangeEnabled && !depot.gasSaleEnabled && !depot.consigneEnabled && (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="size-4" aria-hidden />
            Aucun service suppl\u00E9mentaire n\u0027est activ\u00E9 pour ce point de vente.
          </p>
        )}
      </VendorSectionCard>

      <div className="flex justify-start">
        <Button
          variant="ghost"
          size="sm"
          render={<Link prefetch={false} href={LIST_HREF} />}
        >
          <ArrowLeft className="size-4 mr-2" aria-hidden />
          Retour \u00E0 Mes points de vente
        </Button>
      </div>
    </div>
  )
}