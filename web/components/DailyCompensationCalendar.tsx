"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cycleDayKey } from "@/lib/payment-flow"
import { cn } from "@/lib/utils"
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

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

function todayKey() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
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

  const [viewMonthOverride, setViewMonthOverride] = useState<Date | null>(null)
  const viewMonth = viewMonthOverride ?? initialMonth

  const monthOptions = useMemo(() => {
    const keys = new Set<string>()
    for (const cycle of cycles) {
      keys.add(monthKey(new Date(cycle.period_start)))
    }
    keys.add(monthKey(viewMonth))
    return Array.from(keys)
      .sort()
      .map((key) => {
        const [y, m] = key.split("-").map(Number)
        const date = new Date(y, m - 1, 1)
        return {
          key,
          label: date.toLocaleDateString("es-AR", { month: "long", year: "numeric" }),
        }
      })
  }, [cycles, viewMonth])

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

  const today = todayKey()
  const currentMonthKey = monthKey(viewMonth)

  const shiftMonth = (delta: number) => {
    setViewMonthOverride(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + delta, 1))
  }

  const goToToday = () => {
    const cycle = cycleByDay.get(today)
    if (cycle) {
      setViewMonthOverride(monthStart(new Date(cycle.period_start)))
      onSelectCycle(cycle.id)
      return
    }
    setViewMonthOverride(monthStart(new Date()))
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm">
      <div className="border-b bg-[linear-gradient(135deg,hsl(var(--primary)/0.12),hsl(var(--muted)/0.5))] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 rounded-full bg-background/80 shadow-sm"
              onClick={() => shiftMonth(-1)}
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 rounded-full bg-background/80 shadow-sm"
              onClick={() => shiftMonth(1)}
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Select
            value={currentMonthKey}
            onValueChange={(value) => {
              const [y, m] = value.split("-").map(Number)
              setViewMonthOverride(new Date(y, m - 1, 1))
            }}
          >
            <SelectTrigger className="h-9 min-w-[10rem] border-0 bg-background/80 capitalize shadow-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {monthOptions.map((option) => (
                <SelectItem key={option.key} value={option.key} className="capitalize">
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-full bg-background/80 text-xs shadow-sm"
            onClick={goToToday}
          >
            Hoy
          </Button>
        </div>
      </div>

      <div className="p-3 sm:p-4">
        <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {grid.map((cell, index) => {
            if (cell.day == null || cell.key == null) {
              return <div key={`empty-${index}`} className="aspect-square" />
            }
            const cycle = cycleByDay.get(cell.key)
            const selected = cycle?.id === selectedCycleId
            const paymentDue = paymentDueDayKeys.has(cell.key)
            const hasCycle = Boolean(cycle)
            const isToday = cell.key === today

            return (
              <button
                key={cell.key}
                type="button"
                disabled={!hasCycle}
                onClick={() => {
                  if (!cycle) return
                  setViewMonthOverride(monthStart(new Date(cycle.period_start)))
                  onSelectCycle(cycle.id)
                }}
                className={cn(
                  "relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm font-semibold transition-all",
                  hasCycle && "cursor-pointer hover:-translate-y-0.5 hover:shadow-md",
                  !hasCycle && "cursor-default text-muted-foreground/35",
                  selected && "bg-primary text-primary-foreground shadow-md ring-2 ring-primary/30",
                  paymentDue && !selected && "bg-amber-50 text-amber-950 ring-2 ring-amber-400/80",
                  hasCycle && !selected && !paymentDue && "border border-border/70 bg-background hover:bg-muted/60",
                  isToday && !selected && "ring-1 ring-foreground/25",
                )}
              >
                <span>{cell.day}</span>
                {hasCycle && !selected ? (
                  <span
                    className={cn(
                      "absolute bottom-1.5 h-1 w-1 rounded-full",
                      paymentDue ? "bg-amber-600" : "bg-primary/50",
                    )}
                  />
                ) : null}
              </button>
            )
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-md bg-primary" />
            Seleccionado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-md bg-amber-50 ring-2 ring-amber-400/80" />
            Pago pendiente
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-md border border-border/70 bg-background" />
            Día con ciclo
          </span>
        </div>
      </div>
    </div>
  )
}
