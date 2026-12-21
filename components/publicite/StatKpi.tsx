"use client";

import type { ComponentType } from "react";
import { cn } from "@/lib/utils";

interface StatKpiProps {
  titre: string;
  nombre: number;
  icône: ComponentType<{ className?: string }>;
  couleur?: "primary" | "success" | "info" | "warning" | "destructive";
  description?: string;
}

export function StatKpi({
  titre,
  nombre,
  icône: Icone,
  couleur = "primary",
  description,
}: StatKpiProps) {
  const colorClass =
    couleur === "primary"
      ? "bg-primary/10 text-primary"
      : couleur === "success"
        ? "bg-success/10 text-success"
        : couleur === "info"
          ? "bg-info/10 text-info"
          : couleur === "warning"
            ? "bg-warning/10 text-warning"
            : "bg-destructive/10 text-destructive";

  const nombreClass = nombre > 0 ? "text-foreground" : "text-muted-foreground";

  return (
    <div className="bg-card p-5 rounded-lg border border-border">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground">{titre}</p>
        <span
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-lg",
            colorClass
          )}
        >
          <Icone className="size-4" />
        </span>
      </div>
      <p className={cn("mt-2 text-2xl font-extrabold tabular-nums", nombreClass)}>
        {nombre}
      </p>
      {description ? (
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}
