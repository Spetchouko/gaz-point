"use client"

import type { ReactNode } from "react"
import { AlertCircle, Inbox, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { AdminStatCard } from "@/app/_components/dashboard/admin"
import { formatNumber, formatPercent } from "@/lib/analytics/stats"
import type { MetricTrend } from "./types"

export { formatNumber, formatPercent }

export function SectionCard({
  title,
  description,
  icon,
  action,
  children,
  className,
  contentClassName,
}: {
  title: string
  description?: string
  icon?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  contentClassName?: string
}) {
  return (
    <Card className={cn("admin-card", className)}>
      <CardHeader className="admin-card__header">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {icon && (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-green-50 text-green-700">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <CardTitle className="admin-card__title">{title}</CardTitle>
            {description && (
              <CardDescription className="admin-card__description">{description}</CardDescription>
            )}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </CardHeader>
      <CardContent className={cn("admin-card__content", contentClassName)}>{children}</CardContent>
    </Card>
  )
}

export function trendProps(
  trend: MetricTrend | undefined,
  label = "vs période précédente"
): { value: number; label: string; up: boolean } | undefined {
  if (!trend || trend.change === null) return undefined
  return {
    value: Math.abs(trend.change),
    label: `${label} (%)`,
    up: trend.direction !== "down",
  }
}

export function KpiCard({
  title,
  value,
  icon,
  hint,
  trend,
  iconColor,
  badge,
  loading,
}: {
  title: string
  value: string | number
  icon: ReactNode
  hint?: string
  trend?: MetricTrend
  iconColor?: "green" | "blue" | "orange" | "purple" | "red" | "emerald"
  badge?: { label: string; variant?: "success" | "warning" | "destructive" | "info" | "neutral" }
  loading?: boolean
}) {
  return (
    <AdminStatCard
      title={title}
      value={value}
      icon={icon}
      label={hint}
      iconColor={iconColor}
      trend={trendProps(trend)}
      badge={badge}
      loading={loading}
    />
  )
}

export function TrendBadge({ trend }: { trend: MetricTrend }) {
  if (trend.change === null) {
    return <span className="text-xs text-muted-foreground">—</span>
  }
  const up = trend.direction !== "down"
  const flat = trend.direction === "flat"
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        flat
          ? "bg-muted text-muted-foreground"
          : up
            ? "bg-green-50 text-green-700"
            : "bg-red-50 text-red-700"
      )}
    >
      {flat ? "=" : up ? "▲" : "▼"} {formatPercent(Math.abs(trend.change), 1)}
    </span>
  )
}

export function EmptyPanel({
  title,
  description,
  icon,
  action,
  compact = false,
}: {
  title: string
  description: string
  icon?: ReactNode
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        "admin-empty flex flex-col items-center justify-center text-center",
        compact ? "py-6" : "py-10"
      )}
    >
      <div className="admin-empty__icon">{icon ?? <Inbox className="size-6" />}</div>
      <p className="admin-empty__title">{title}</p>
      <p className="admin-empty__description max-w-md">{description}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function ErrorPanel({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="admin-alert admin-alert--destructive flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-4 shrink-0" />
        <p className="text-sm">{message}</p>
      </div>
      {onRetry && (
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          <RefreshCw className="mr-1.5 size-3.5" />
          Réessayer
        </Button>
      )}
    </div>
  )
}

export function LoadingGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="admin-grid admin-grid--4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="admin-stat-card">
          <div className="admin-skeleton admin-skeleton--text mb-2" />
          <div className="admin-skeleton admin-skeleton--card" />
          <div className="admin-skeleton admin-skeleton--text mt-2 w-1/2" />
        </div>
      ))}
    </div>
  )
}

export function BarList({
  rows,
  valueLabel = "visiteurs",
  max: maxOverride,
}: {
  rows: Array<{ key: string; label: string; value: number; hint?: string }>
  valueLabel?: string
  max?: number
}) {
  const max = maxOverride ?? Math.max(1, ...rows.map((row) => row.value))
  return (
    <ul className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.key} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="truncate font-medium text-foreground">{row.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {formatNumber(row.value)} {valueLabel}
              {row.hint ? ` · ${row.hint}` : ""}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-green-600/80"
              style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

export type DataColumn<T> = {
  key: string
  header: string
  className?: string
  render: (row: T, index: number) => ReactNode
}

export function DataTable<T>({
  columns,
  rows,
  keyOf,
  empty,
}: {
  columns: DataColumn<T>[]
  rows: T[]
  keyOf: (row: T) => string
  empty?: ReactNode
}) {
  if (rows.length === 0) {
    return <div className="py-6">{empty}</div>
  }
  return (
    <div className="admin-table__wrap -mx-4 sm:mx-0">
      <table className="admin-table__table w-full">
        <thead className="admin-table__thead">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={cn("admin-table__th", column.className)}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={keyOf(row)} className="admin-table__tbody-tr">
              {columns.map((column) => (
                <td key={column.key} className={cn("admin-table__td", column.className)}>
                  {column.render(row, index)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SplitList({
  left,
  right,
}: {
  left: { title: string; rows: Array<{ key: string; label: string; value: number; hint?: string }> }
  right: { title: string; rows: Array<{ key: string; label: string; value: number; hint?: string }> }
}) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {left.title}
        </p>
        <BarList rows={left.rows} />
      </div>
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {right.title}
        </p>
        <BarList rows={right.rows} />
      </div>
    </div>
  )
}
