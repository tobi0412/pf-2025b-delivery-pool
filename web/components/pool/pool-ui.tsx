import type { ComponentType, ReactNode } from "react"
import { cn } from "@/lib/utils"
import { Card } from "@/components/ui/card"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"

export const poolShellClass =
  "relative gap-0 overflow-hidden border border-border/70 p-0 shadow-xl before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-10 before:h-1 before:bg-gradient-to-r before:from-secondary before:via-primary before:to-secondary"

export const poolHeaderClass =
  "relative border-b border-border/60 bg-gradient-to-br from-primary/[0.04] via-card to-secondary/[0.05] px-6 py-5"

export const poolSubPanelClass =
  "rounded-xl border border-border/60 bg-card/80 p-4 shadow-sm"

/** Sección plana dentro del shell (sin card extra). */
export const poolSectionClass = "space-y-3"

/** Lista de filas con divisor, sin card por ítem. */
export const poolListClass = "divide-y divide-border/60"

export const poolListRowClass =
  "flex flex-wrap items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0"

/** Apila formularios admin sin card por bloque. */
export const poolFlatFormStackClass =
  "space-y-8 [&_[data-slot=card]]:gap-3 [&_[data-slot=card]]:rounded-none [&_[data-slot=card]]:border-0 [&_[data-slot=card]]:border-b [&_[data-slot=card]]:border-border/60 [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:p-0 [&_[data-slot=card]]:pb-8 [&_[data-slot=card]]:shadow-none [&_[data-slot=card]:last-child]:border-0 [&_[data-slot=card]:last-child]:pb-0 [&_[data-slot=card]_h3]:text-base [&_[data-slot=card]_h3]:font-semibold"

export const poolListItemClass =
  "flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-background/60 p-3 text-sm transition-all hover:border-primary/25 hover:bg-muted/25 hover:shadow-sm"

export const poolTabsListClass =
  "h-auto w-full flex-wrap justify-start gap-1 rounded-xl border border-border/50 bg-muted/40 p-1.5"

export const poolTabsTriggerClass =
  "inline-flex items-center rounded-lg px-3 py-2 text-sm font-medium data-[state=active]:border data-[state=active]:border-primary/20 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm"

type PoolSectionTitleProps = {
  icon: ComponentType<{ className?: string }>
  children: ReactNode
}

export function PoolSectionTitle({ icon: Icon, children }: PoolSectionTitleProps) {
  return (
    <div>
      <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
          <Icon className="h-3.5 w-3.5 text-primary" />
        </span>
        {children}
      </div>
      <div className="mt-2.5 h-0.5 w-10 rounded-full bg-gradient-to-r from-secondary to-primary" />
    </div>
  )
}

type PoolStatChipProps = {
  icon: ComponentType<{ className?: string }>
  label: string
  value: ReactNode
}

export function PoolStatChip({ icon: Icon, label, value }: PoolStatChipProps) {
  return (
    <div className="flex min-w-[8.5rem] flex-1 items-center gap-2.5 rounded-lg border border-border/50 bg-background/70 px-3 py-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted/80">
        <Icon className="h-4 w-4 text-primary" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-semibold text-foreground">{value}</p>
      </div>
    </div>
  )
}

type PoolRoleBadgeProps = {
  variant: "admin" | "member" | "inactive"
  children: ReactNode
}

export function PoolRoleBadge({ variant, children }: PoolRoleBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm",
        variant === "admin" && "bg-primary text-primary-foreground",
        variant === "member" &&
          "border border-border/70 bg-background/80 text-foreground",
        variant === "inactive" && "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  )
}

type PoolEmptyStateProps = {
  icon: ComponentType<{ className?: string }>
  title: string
  description: ReactNode
  action?: ReactNode
  className?: string
}

export function PoolEmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: PoolEmptyStateProps) {
  return (
    <Card
      className={cn(
        "border border-dashed border-primary/20 bg-gradient-to-br from-card via-card to-primary/[0.03] p-10 text-center shadow-lg",
        className,
      )}
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-primary/15">
        <Icon className="h-7 w-7 text-primary" />
      </div>
      <p className="mt-4 text-lg font-bold text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </Card>
  )
}

type PoolSelectorItem = {
  id: number
  name: string
  stats?: string
}

type PoolSelectorProps = {
  pools: PoolSelectorItem[]
  activePoolId: number
  onSelect: (poolId: number) => void
}

export function PoolSelector({ pools, activePoolId, onSelect }: PoolSelectorProps) {
  return (
    <div className="rounded-xl border border-border/70 bg-card/80 p-2 shadow-sm">
      <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-wide text-primary">
        Cooperativas activas
      </p>
      <div className="flex flex-wrap gap-1.5">
        {pools.map((pool) => {
          const active = activePoolId === pool.id
          return (
            <button
              key={pool.id}
              type="button"
              onClick={() => onSelect(pool.id)}
              className={cn(
                "min-w-[9rem] flex-1 rounded-lg border px-3 py-2.5 text-left transition-all sm:max-w-[14rem]",
                active
                  ? "border-primary/25 bg-card shadow-md ring-1 ring-primary/10"
                  : "border-transparent bg-transparent hover:border-border/70 hover:bg-background/60",
              )}
            >
              <span
                className={cn(
                  "block truncate text-sm font-semibold",
                  active ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {pool.name}
              </span>
              {pool.stats ? (
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                  {pool.stats}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

type PoolTabsListProps = {
  children: ReactNode
  className?: string
}

export function PoolTabsList({ children, className }: PoolTabsListProps) {
  return <TabsList className={cn(poolTabsListClass, className)}>{children}</TabsList>
}

type PoolTabsTriggerProps = {
  value: string
  children: ReactNode
  className?: string
}

export function PoolTabsTrigger({ value, children, className }: PoolTabsTriggerProps) {
  return (
    <TabsTrigger value={value} className={cn(poolTabsTriggerClass, className)}>
      {children}
    </TabsTrigger>
  )
}
