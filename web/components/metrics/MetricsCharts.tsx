"use client"

import { useMemo } from "react"
import type { ComponentType } from "react"
import dynamic from "next/dynamic"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { BucketCount, DailyCount, HourlyCount, WeekdayCount } from "@/lib/metrics-api"
import { WEEKDAY_LABELS } from "@/lib/metrics-api"
import { cn } from "@/lib/utils"

function chartConfig(label: string, colorVar: string): ChartConfig {
  return {
    count: {
      label,
      theme: {
        light: colorVar,
        dark: colorVar,
      },
    },
  }
}

const dayChartConfig = chartConfig("Pedidos", "var(--chart-1)")
const hourChartConfig = chartConfig("Pedidos", "var(--chart-2)")
const weekdayChartConfig = chartConfig("Pedidos", "var(--chart-4)")
const durationChartConfig = chartConfig("Entregas", "var(--chart-3)")
const distanceChartConfig = chartConfig("Entregas", "var(--chart-5)")

const CHART_MARGIN = { left: 4, right: 12, top: 12, bottom: 4 }
type RechartsDynamicComponent = ComponentType<Record<string, unknown>>

const Area = dynamic(() => import("recharts").then((module) => module.Area as unknown as RechartsDynamicComponent), { ssr: false })
const Bar = dynamic(() => import("recharts").then((module) => module.Bar as unknown as RechartsDynamicComponent), { ssr: false })
const BarChart = dynamic(() => import("recharts").then((module) => module.BarChart), { ssr: false })
const CartesianGrid = dynamic(() => import("recharts").then((module) => module.CartesianGrid), { ssr: false })
const Cell = dynamic(() => import("recharts").then((module) => module.Cell), { ssr: false })
const Line = dynamic(() => import("recharts").then((module) => module.Line as unknown as RechartsDynamicComponent), { ssr: false })
const LineChart = dynamic(() => import("recharts").then((module) => module.LineChart), { ssr: false })
const XAxis = dynamic(() => import("recharts").then((module) => module.XAxis as unknown as RechartsDynamicComponent), { ssr: false })
const YAxis = dynamic(() => import("recharts").then((module) => module.YAxis as unknown as RechartsDynamicComponent), { ssr: false })

function formatPctOfTotal(value: number, total: number): string {
  if (total <= 0) return "0%"
  return `${Math.round((value / total) * 100)}%`
}

function peakIndex(values: number[]): number {
  let peak = 0
  for (let i = 1; i < values.length; i++) {
    if (values[i] > values[peak]) peak = i
  }
  return peak
}

export function ChartInsight({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-3 rounded-lg border border-border/50 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
      {children}
    </p>
  )
}

export function OrdersByDayChart({ data }: { data: DailyCount[] }) {
  const chartData = useMemo(
    () =>
      data.map((row) => ({
        label: new Date(row.date).toLocaleDateString("es-AR", { day: "2-digit", month: "short" }),
        count: row.count,
      })),
    [data],
  )

  const total = useMemo(() => chartData.reduce((acc, row) => acc + row.count, 0), [chartData])
  const peak = useMemo(() => {
    if (chartData.length === 0) return null
    const idx = peakIndex(chartData.map((row) => row.count))
    return chartData[idx]
  }, [chartData])
  const avgPerDay = chartData.length > 0 ? (total / chartData.length).toFixed(1) : null

  if (chartData.length === 0) {
    return <EmptyChart message="Sin entregas en el período" />
  }

  return (
    <div>
      <ChartInsight>
        {total} entregas · promedio {avgPerDay}/día
        {peak ? ` · pico ${peak.label} (${peak.count})` : ""}
      </ChartInsight>
      <ChartContainer config={dayChartConfig} className="aspect-[16/9] min-h-[220px] w-full">
        <LineChart data={chartData} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id="ordersDayFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-count)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--color-count)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="4 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Area
            type="monotone"
            dataKey="count"
            stroke="none"
            fill="url(#ordersDayFill)"
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="count"
            stroke="var(--color-count)"
            strokeWidth={2.5}
            dot={{ r: 3, fill: "var(--color-count)", strokeWidth: 0 }}
            activeDot={{ r: 5, strokeWidth: 0 }}
          />
        </LineChart>
      </ChartContainer>
    </div>
  )
}

export function OrdersByHourChart({ data }: { data: HourlyCount[] }) {
  const { chartData, total, peakHour, peakCount } = useMemo(() => {
    const byHour = new Map<number, number>()
    for (const row of data) {
      byHour.set(row.hour, row.count)
    }
    const rows = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, "0")}h`,
      count: byHour.get(hour) ?? 0,
    }))
    const sum = rows.reduce((acc, row) => acc + row.count, 0)
    const idx = peakIndex(rows.map((row) => row.count))
    return {
      chartData: rows,
      total: sum,
      peakHour: rows[idx]?.label ?? null,
      peakCount: rows[idx]?.count ?? 0,
    }
  }, [data])

  if (total === 0) {
    return <EmptyChart message="Sin entregas en el período" />
  }

  const peakIdx = chartData.findIndex((row) => row.label === peakHour)

  return (
    <div>
      <ChartInsight>
        Hora pico {peakHour} ({peakCount} pedidos, {formatPctOfTotal(peakCount, total)} del total)
      </ChartInsight>
      <ChartContainer config={hourChartConfig} className="aspect-[16/9] min-h-[220px] w-full">
        <BarChart data={chartData} margin={CHART_MARGIN}>
          <CartesianGrid vertical={false} strokeDasharray="4 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={3} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={28}>
            {chartData.map((row, index) => (
              <Cell
                key={row.label}
                fill="var(--color-count)"
                fillOpacity={index === peakIdx ? 1 : 0.55}
              />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  )
}

export function OrdersByWeekdayChart({ data }: { data: WeekdayCount[] }) {
  const { chartData, total, peakDay, peakCount } = useMemo(() => {
    const byWeekday = new Map<number, number>()
    for (const row of data) {
      byWeekday.set(row.weekday, row.count)
    }
    const rows = WEEKDAY_LABELS.map((label, index) => ({
      label,
      count: byWeekday.get(index + 1) ?? 0,
    }))
    const sum = rows.reduce((acc, row) => acc + row.count, 0)
    const idx = peakIndex(rows.map((row) => row.count))
    return {
      chartData: rows,
      total: sum,
      peakDay: rows[idx]?.label ?? null,
      peakCount: rows[idx]?.count ?? 0,
    }
  }, [data])

  if (total === 0) {
    return <EmptyChart message="Sin entregas en el período" />
  }

  const peakIdx = chartData.findIndex((row) => row.label === peakDay)

  return (
    <div>
      <ChartInsight>
        Día más activo: {peakDay} ({peakCount} pedidos, {formatPctOfTotal(peakCount, total)})
      </ChartInsight>
      <ChartContainer config={weekdayChartConfig} className="aspect-[16/9] min-h-[220px] w-full">
        <BarChart data={chartData} margin={CHART_MARGIN}>
          <CartesianGrid vertical={false} strokeDasharray="4 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={36}>
            {chartData.map((row, index) => (
              <Cell
                key={row.label}
                fill="var(--color-count)"
                fillOpacity={index === peakIdx ? 1 : 0.55}
              />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  )
}

export function BucketBarChart({
  data,
  emptyMessage,
  variant = "duration",
}: {
  data: BucketCount[]
  emptyMessage: string
  variant?: "duration" | "distance"
}) {
  const config = variant === "distance" ? distanceChartConfig : durationChartConfig
  const total = useMemo(() => data.reduce((acc, row) => acc + row.count, 0), [data])
  const dominant = useMemo(() => {
    if (total === 0) return null
    return data.reduce((best, row) => (row.count > best.count ? row : best), data[0])
  }, [data, total])

  if (total === 0) {
    return <EmptyChart message={emptyMessage} />
  }

  const chartData = data.map((row) => ({
    ...row,
    pct: Math.round((row.count / total) * 100),
  }))
  const peakIdx = dominant ? chartData.findIndex((row) => row.label === dominant.label) : -1

  return (
    <div>
      {dominant ? (
        <ChartInsight>
          {dominant.label}: {dominant.count} pedidos ({formatPctOfTotal(dominant.count, total)} del total)
        </ChartInsight>
      ) : null}
      <ChartContainer config={config} className="aspect-[16/9] min-h-[220px] w-full">
        <BarChart data={chartData} margin={CHART_MARGIN}>
          <CartesianGrid vertical={false} strokeDasharray="4 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, _name, item) => {
                  const pct = item.payload?.pct ?? 0
                  return (
                    <span className="font-mono font-medium tabular-nums">
                      {Number(value).toLocaleString()} ({pct}%)
                    </span>
                  )
                }}
              />
            }
          />
          <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={48}>
            {chartData.map((row, index) => (
              <Cell
                key={row.label}
                fill="var(--color-count)"
                fillOpacity={0.45 + (index / Math.max(chartData.length - 1, 1)) * 0.55}
                className={cn(index === peakIdx && "drop-shadow-sm")}
              />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  )
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-border/70 bg-muted/20 px-4 text-center text-sm text-muted-foreground">
      {message}
    </div>
  )
}

export type BusinessShareRow = {
  name: string
  value: number
  sharePct?: number | null
}

const shareChartConfig = chartConfig("Entregas", "var(--chart-1)")

export function BusinessShareBarChart({
  data,
  emptyMessage = "Sin entregas por comercio en el período",
  valueLabel = "entregas",
}: {
  data: BusinessShareRow[]
  emptyMessage?: string
  valueLabel?: string
}) {
  const chartData = useMemo(() => {
    const sorted = [...data].filter((row) => row.value > 0).sort((a, b) => b.value - a.value)
    const total = sorted.reduce((acc, row) => acc + row.value, 0)
    return sorted.slice(0, 8).map((row) => ({
      name: row.name.length > 18 ? `${row.name.slice(0, 16)}…` : row.name,
      fullName: row.name,
      count: row.value,
      pct: row.sharePct != null ? Math.round(row.sharePct * 100) : total > 0 ? Math.round((row.value / total) * 100) : 0,
    }))
  }, [data])

  if (chartData.length === 0) {
    return <EmptyChart message={emptyMessage} />
  }

  const top = chartData[0]

  return (
    <div>
      <ChartInsight>
        {top.fullName} lidera con {top.count} {valueLabel} ({top.pct}% del pool)
      </ChartInsight>
      <ChartContainer config={shareChartConfig} className="aspect-[16/10] min-h-[240px] w-full">
        <BarChart data={chartData} layout="vertical" margin={{ left: 4, right: 16, top: 8, bottom: 4 }}>
          <CartesianGrid horizontal={false} strokeDasharray="4 4" />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            tickLine={false}
            axisLine={false}
            width={88}
            tick={{ fontSize: 11 }}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ""}
                formatter={(value, _name, item) => (
                  <span className="font-mono font-medium tabular-nums">
                    {Number(value).toLocaleString()} ({item.payload?.pct ?? 0}%)
                  </span>
                )}
              />
            }
          />
          <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={22} fill="var(--color-count)" />
        </BarChart>
      </ChartContainer>
    </div>
  )
}
