"use client"

import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { BucketCount, DailyCount, HourlyCount, WeekdayCount } from "@/lib/metrics-api"
import { WEEKDAY_LABELS } from "@/lib/metrics-api"

const dayChartConfig = {
  count: { label: "Pedidos", color: "hsl(var(--primary))" },
} satisfies ChartConfig

const hourChartConfig = {
  count: { label: "Pedidos", color: "hsl(var(--chart-2))" },
} satisfies ChartConfig

const bucketChartConfig = {
  count: { label: "Pedidos", color: "hsl(var(--chart-3))" },
} satisfies ChartConfig

export function OrdersByDayChart({ data }: { data: DailyCount[] }) {
  const chartData = data.map((row) => ({
    label: new Date(row.date).toLocaleDateString("es-AR", { day: "2-digit", month: "short" }),
    count: row.count,
  }))

  if (chartData.length === 0) {
    return <EmptyChart message="Sin entregas en el período" />
  }

  return (
    <ChartContainer config={dayChartConfig} className="aspect-[16/9] min-h-[220px] w-full">
      <LineChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Line type="monotone" dataKey="count" stroke="var(--color-count)" strokeWidth={2} dot />
      </LineChart>
    </ChartContainer>
  )
}

export function OrdersByHourChart({ data }: { data: HourlyCount[] }) {
  const byHour = new Map<number, number>()
  for (const row of data) {
    byHour.set(row.hour, row.count)
  }
  const chartData = Array.from({ length: 24 }, (_, hour) => ({
    label: `${String(hour).padStart(2, "0")}h`,
    count: byHour.get(hour) ?? 0,
  }))

  return (
    <ChartContainer config={hourChartConfig} className="aspect-[16/9] min-h-[220px] w-full">
      <BarChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={3} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="count" fill="var(--color-count)" radius={4} />
      </BarChart>
    </ChartContainer>
  )
}

export function OrdersByWeekdayChart({ data }: { data: WeekdayCount[] }) {
  const byWeekday = new Map<number, number>()
  for (const row of data) {
    byWeekday.set(row.weekday, row.count)
  }
  const chartData = WEEKDAY_LABELS.map((label, index) => ({
    label,
    count: byWeekday.get(index + 1) ?? 0,
  }))

  return (
    <ChartContainer config={hourChartConfig} className="aspect-[16/9] min-h-[220px] w-full">
      <BarChart data={chartData} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="count" fill="var(--color-count)" radius={4} />
      </BarChart>
    </ChartContainer>
  )
}

export function BucketBarChart({ data, emptyMessage }: { data: BucketCount[]; emptyMessage: string }) {
  const total = data.reduce((acc, row) => acc + row.count, 0)
  if (total === 0) {
    return <EmptyChart message={emptyMessage} />
  }

  return (
    <ChartContainer config={bucketChartConfig} className="aspect-[16/9] min-h-[220px] w-full">
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="count" fill="var(--color-count)" radius={4} />
      </BarChart>
    </ChartContainer>
  )
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-border/70 bg-muted/20 px-4 text-center text-sm text-muted-foreground">
      {message}
    </div>
  )
}
