"use client"

import type { ComponentType, ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  CommercePanelTitle,
  commercePanelClass,
  commercePanelHeaderClass,
} from "@/components/commerce/commerce-ui"
import { cn } from "@/lib/utils"

export function MetricsToolbarCard({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card/80 p-4 shadow-sm sm:p-5">
      {children}
    </div>
  )
}

const GRID_COLS = {
  auto: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5",
  three: "grid-cols-1 sm:grid-cols-3",
  four: "grid-cols-2 lg:grid-cols-4",
  six: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-3",
} as const

export function MetricGrid({
  children,
  cols = "auto",
  className,
}: {
  children: ReactNode
  cols?: keyof typeof GRID_COLS
  className?: string
}) {
  return <div className={cn("grid gap-3", GRID_COLS[cols], className)}>{children}</div>
}

type MetricCardProps = {
  label: string
  value: ReactNode
  hint?: string
  icon?: ComponentType<{ className?: string }>
  tone?: "default" | "warning" | "success"
}

export function MetricCard({ label, value, hint, icon: Icon, tone = "default" }: MetricCardProps) {
  return (
    <div
      className={cn(
        "flex h-full min-h-[5.5rem] flex-col justify-between rounded-xl border border-border/60 bg-card px-3.5 py-3 shadow-sm",
        tone === "warning" && "border-amber-500/35 bg-amber-500/[0.05]",
        tone === "success" && "border-emerald-500/35 bg-emerald-500/[0.05]",
      )}
    >
      <div className="flex items-start gap-2.5">
        {Icon ? (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <Icon className="h-4 w-4 text-primary" />
          </span>
        ) : null}
        <p className="text-[10px] font-semibold uppercase leading-snug tracking-wide text-muted-foreground">
          {label}
        </p>
      </div>
      <div className={cn(Icon && "pl-[2.625rem]")}>
        <p className="text-lg font-bold tabular-nums leading-tight text-foreground">{value}</p>
        {hint ? <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  )
}

/** @deprecated use MetricCard inside MetricGrid */
export function MetricsKpi(props: MetricCardProps) {
  return <MetricCard {...props} />
}

export function MetricsOverviewStrip({
  children,
  loading,
  cols = "auto",
}: {
  children: ReactNode
  loading?: boolean
  cols?: keyof typeof GRID_COLS
}) {
  if (loading) {
    return (
      <MetricGrid cols={cols}>
        {Array.from({ length: cols === "three" ? 3 : cols === "four" ? 4 : 5 }).map((_, i) => (
          <Skeleton key={i} className="min-h-[5.5rem] rounded-xl" />
        ))}
      </MetricGrid>
    )
  }
  return <MetricGrid cols={cols}>{children}</MetricGrid>
}

export function MetricsTabPanel({
  title,
  subtitle,
  icon,
  children,
  actions,
}: {
  title: string
  subtitle?: string
  icon?: ComponentType<{ className?: string }>
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className={cn(commercePanelClass, "flex flex-col")}>
      <div className={cn("flex flex-wrap items-start justify-between gap-3", commercePanelHeaderClass)}>
        <CommercePanelTitle icon={icon} title={title} subtitle={subtitle} />
        {actions}
      </div>
      <div className="space-y-5 p-4 sm:p-6">{children}</div>
    </div>
  )
}

export function MetricsSubheading({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-1">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{children}</h3>
      <Separator />
    </div>
  )
}

export function MetricsTable({
  columns,
  rows,
  emptyMessage,
}: {
  columns: { key: string; label: string; align?: "left" | "right" }[]
  rows: { key: string | number; cells: Record<string, ReactNode> }[]
  emptyMessage?: string
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border/70 bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
        {emptyMessage ?? "Sin datos en el período"}
      </p>
    )
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-border/60">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-border/60 bg-muted/40 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn("px-4 py-2.5", col.align === "right" && "text-right")}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.key}
              className={cn("border-t border-border/40", index % 2 === 1 && "bg-muted/15")}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn(
                    "px-4 py-2.5 text-foreground",
                    col.align === "right" && "text-right tabular-nums",
                    col.key === columns[0]?.key && "font-medium",
                  )}
                >
                  {row.cells[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SuccessRateBadge({ rate }: { rate: number | null | undefined }) {
  if (rate == null) return <span className="text-muted-foreground">—</span>
  const pct = Math.round(rate * 100)
  const variant = pct >= 90 ? "default" : pct >= 75 ? "secondary" : "destructive"
  return <Badge variant={variant}>{pct}%</Badge>
}

export function QuotaBar({
  label,
  current,
  max,
}: {
  label: string
  current: number
  max: number | null | undefined
}) {
  const pct = max != null && max > 0 ? Math.min(100, Math.round((current / max) * 100)) : null
  return (
    <div className="flex h-full min-h-[5.5rem] flex-col justify-center space-y-2 rounded-xl border border-border/60 bg-card px-4 py-3 shadow-sm">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {current}
          {max != null ? ` / ${max}` : ""}
          {pct != null ? ` (${pct}%)` : ""}
        </span>
      </div>
      {pct != null ? <Progress value={pct} className="h-2" /> : null}
    </div>
  )
}

export function MetricsAlertStrip({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
      {children}
    </div>
  )
}

export function TabLoadingSkeleton() {
  return (
    <div className="space-y-4">
      <MetricGrid cols="four">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="min-h-[5.5rem] rounded-xl" />
        ))}
      </MetricGrid>
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  )
}

export function MetricsCallout({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-primary/20 bg-primary/[0.05] px-4 py-3 text-sm leading-relaxed text-muted-foreground">
      {children}
    </p>
  )
}

export function TrendBadge({ trend }: { trend: string | null | undefined }) {
  const label =
    trend === "mejorando" ? "Mejorando" : trend === "empeorando" ? "Empeorando" : "Estable"
  const variant =
    trend === "mejorando" ? "default" : trend === "empeorando" ? "destructive" : "secondary"
  return <Badge variant={variant}>{label}</Badge>
}

export function MetricsInfoTile({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: ReactNode
}) {
  return (
    <div className="flex h-full min-h-[5.5rem] items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 shadow-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/80">
        <Icon className="h-4 w-4 text-primary" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-sm font-semibold text-foreground">{value}</p>
      </div>
    </div>
  )
}
