"use client"

import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { MetricsPeriod, PoolMetricsResponse } from "@/lib/metrics-api"
import { formatPeriodRange } from "@/lib/metrics-api"
import { cn } from "@/lib/utils"

const PERIOD_OPTIONS: { id: MetricsPeriod; label: string }[] = [
  { id: "7d", label: "7 días" },
  { id: "30d", label: "30 días" },
  { id: "liquidation", label: "Liquidación" },
]

type Props = {
  period: MetricsPeriod
  periodInfo: PoolMetricsResponse["period"] | null
  loadingPeriod?: boolean
  onPeriodChange: (period: MetricsPeriod) => void
  onRefresh?: () => void
  refreshing?: boolean
  liquidationSelector?: React.ReactNode
  embedded?: boolean
}

export function MetricsPeriodSelector({
  period,
  periodInfo,
  loadingPeriod,
  onPeriodChange,
  onRefresh,
  refreshing,
  liquidationSelector,
  embedded = false,
}: Props) {
  return (
    <div className="space-y-3">
      <div
        className={cn(
          "flex flex-wrap items-center gap-2",
          !embedded && "rounded-lg border bg-muted/20 p-1",
        )}
      >
        {PERIOD_OPTIONS.map((option) => (
          <Button
            key={option.id}
            type="button"
            size="sm"
            variant={period === option.id ? "default" : "ghost"}
            onClick={() => onPeriodChange(option.id)}
          >
            {option.label}
          </Button>
        ))}
        {onRefresh ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto gap-2"
            onClick={onRefresh}
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            Actualizar
          </Button>
        ) : null}
        {periodInfo ? (
          <span className={cn("px-2 text-xs text-muted-foreground", !onRefresh && "ml-auto")}>
            {formatPeriodRange(periodInfo.start, periodInfo.end)}
          </span>
        ) : loadingPeriod ? (
          <Skeleton className={cn("h-4 w-36", !onRefresh && "ml-auto")} />
        ) : null}
      </div>
      {period === "liquidation" && liquidationSelector ? liquidationSelector : null}
    </div>
  )
}
