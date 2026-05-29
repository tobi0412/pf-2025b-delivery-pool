"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { cycleDayKey } from "@/lib/payment-flow"
import { ChevronLeft, ChevronRight } from "lucide-react"

type CycleOption = {
  id: number
  period_start: string
  status: string
}

type Props = {
  cycles: CycleOption[]
  selectedCycleId: number | null
  paymentDueDayKeys: Set<string>
  onSelectCycle: (cycleId: number) => void
}

const WEEKDAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sa", "Do"]

function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export default function DailyCompensationCalendar({
  cycles,
  selectedCycleId,
  paymentDueDayKeys,
  onSelectCycle,
}: Props) {
  const cycleByDay = useMemo(() => {
    const map = new Map<string, CycleOption>()
    for (const cycle of cycles) {
      map.set(cycleDayKey(cycle.period_start), cycle)
    }
    return map
  }, [cycles])

  const initialMonth = useMemo(() => {
    const selected = cycles.find((c) => c.id === selectedCycleId)
    if (selected) return monthStart(new Date(selected.period_start))
    if (cycles[0]) return monthStart(new Date(cycles[0].period_start))
    return monthStart(new Date())
  }, [cycles, selectedCycleId])

  const [viewMonth, setViewMonth] = useState(initialMonth)

  const grid = useMemo(() => {
    const year = viewMonth.getFullYear()
    const month = viewMonth.getMonth()
    const firstWeekday = (viewMonth.getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells: Array<{ day: number | null; key: string | null }> = []
    for (let i = 0; i < firstWeekday; i++) cells.push({ day: null, key: null })
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      cells.push({ day, key })
    }
    return cells
  }, [viewMonth])

  const monthLabel = viewMonth.toLocaleDateString("es-AR", { month: "long", year: "numeric" })

  return (
    <div className="rounded-lg border bg-muted/15 p-3">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <p className="text-sm font-semibold capitalize">{monthLabel}</p>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-muted-foreground">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {grid.map((cell, index) => {
          if (cell.day == null || cell.key == null) {
            return <div key={`empty-${index}`} className="aspect-square" />
          }
          const cycle = cycleByDay.get(cell.key)
          const selected = cycle?.id === selectedCycleId
          const paymentDue = paymentDueDayKeys.has(cell.key)
          const hasCycle = Boolean(cycle)
          return (
            <button
              key={cell.key}
              type="button"
              disabled={!hasCycle}
              onClick={() => cycle && onSelectCycle(cycle.id)}
              className={[
                "relative aspect-square rounded-md text-xs font-medium transition-colors",
                hasCycle ? "cursor-pointer hover:bg-muted" : "cursor-default text-muted-foreground/40",
                selected ? "bg-primary text-primary-foreground hover:bg-primary/90" : "",
                paymentDue && !selected ? "ring-2 ring-amber-500 bg-amber-50 text-amber-950" : "",
                hasCycle && !selected && !paymentDue ? "bg-background border" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {cell.day}
              {paymentDue && !selected ? (
                <span className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-amber-600" />
              ) : null}
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">
        <span className="mr-3 inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded ring-2 ring-amber-500 bg-amber-50" /> Día con pago pendiente
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-primary" /> Seleccionado
        </span>
      </p>
    </div>
  )
}
