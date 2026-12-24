"use client";

import { cn } from "@/lib/utils";
import { Play } from "lucide-react";

interface Campagne {
  id: string;
  image: string | null;
  mediaType?: string | null;
  linkUrl?: string | null;
  slotIds: string[];
  status: string;
  startAt?: Date | string | null;
  endAt?: Date | string | null;
  priority?: number | null;
  displayOrder?: number | null;
  createdAt?: Date | string | null;
}

interface CampagneCardProps {
  publicites: Campagne[];
  slotId?: string;
  slotLabel?: string;
  slotDescription?: string;
  taille?: "compact" | "standard";
}

const statutLabels: Record<string, string> = {
  active: "En cours",
  scheduled: "Programmée",
  suspended: "Suspendue",
  expired: "Terminée",
  draft: "Brouillon",
};

function getStatusColor(status: string): string {
  switch (status) {
    case "active":
      return "bg-success/15 text-success";
    case "scheduled":
      return "bg-info/15 text-info";
    case "suspended":
      return "bg-warning/15 text-warning";
    case "expired":
      return "bg-destructive/15 text-destructive";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

export function CampagneCard({
  publicites,
  slotId,
  slotLabel,
  slotDescription,
  taille = "standard",
}: CampagneCardProps) {
  const isCompact = taille === "compact";

  const sorted = [...publicites].sort((a, b) => {
    const priorityDiff = (b.priority ?? 0) - (a.priority ?? 0);
    if (priorityDiff !== 0) return priorityDiff;
    const orderDiff = (b.displayOrder ?? 0) - (a.displayOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return (
      new Date(b.createdAt ?? 0).getTime() -
      new Date(a.createdAt ?? 0).getTime()
    );
  });

  return (
    <div
      className={cn(
        "flex flex-col border rounded-xl bg-card p-4 transition-shadow hover:shadow-sm",
        isCompact && "min-h-[220px]"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wider text-primary">
            {slotId || "Emplacement"}
          </div>
          {slotLabel ? (
            <p className="text-sm font-medium text-foreground line-clamp-2">
              {slotLabel}
            </p>
          ) : null}
          {slotDescription ? (
            <p className="text-xs text-muted-foreground line-clamp-2">
              {slotDescription}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 inline-flex items-center rounded px-2 py-1 text-[11px] font-medium bg-muted text-muted-foreground">
          {publicites.length} {publicites.length > 1 ? "campagnes" : "campagne"}
        </span>
      </div>

      {publicites.length === 0 ? (
        <div className="mt-4 flex flex-1 items-center justify-center rounded-lg border border-dashed border-border bg-muted/30 p-4 text-center">
          <p className="text-xs text-muted-foreground">
            Aucune campagne sur cet emplacement
          </p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {sorted.slice(0, 3).map((pub) => (
            <li
              key={pub.id}
              className="flex items-start gap-3 rounded-lg border border-border/60 p-2"
            >
              <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-muted">
                {pub.image ? (
                  pub.mediaType === "video" ? (
                    <div className="flex h-full w-full items-center justify-center bg-black/70 text-white">
                      <Play className="size-4" aria-hidden />
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={pub.image}
                      alt="Visuel de la campagne"
                      className="h-full w-full object-contain"
                      loading="lazy"
                    />
                  )
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[10px] text-muted-foreground">
                    Visuel
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium",
                      getStatusColor(pub.status)
                    )}
                  >
                    {statutLabels[pub.status] || pub.status}
                  </span>
                  {pub.mediaType === "video" ? (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      Vidéo
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {formatDate(pub.startAt)} → {formatDate(pub.endAt)}
                </p>
              </div>
            </li>
          ))}
          {sorted.length > 3 ? (
            <li className="text-[11px] text-muted-foreground">
              + {sorted.length - 3} autre{sorted.length - 3 > 1 ? "s" : ""}
            </li>
          ) : null}
        </ul>
      )}

      {isCompact ? (
        <div className="mt-auto pt-3">
          <a
            href="/dashboard/admin/publicite-platform/campagnes"
            className="text-primary hover:underline text-xs font-medium"
          >
            Voir les campagnes
          </a>
        </div>
      ) : null}
    </div>
  );
}
