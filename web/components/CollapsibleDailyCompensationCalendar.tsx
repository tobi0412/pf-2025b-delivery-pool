"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import DailyCompensationCalendar from "@/components/DailyCompensationCalendar"
import {
  getDailyCalendarCollapsed,
  setDailyCalendarCollapsed,
} from "@/lib/liquidaciones-preferences"
import { cycleDayLabel } from "@/lib/payment-flow"
import { ChevronDown, ChevronUp } from "lucide-react"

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
  subtitle: string
}

export default function CollapsibleDailyCompensationCalendar({
  cycles,
  selectedCycleId,
  paymentDueDayKeys,
  onSelectCycle,
  subtitle,
}: Props) {
  const [collapsed, setCollapsed] = useState(() => getDailyCalendarCollapsed())

  const selected = cycles.find((c) => c.id === selectedCycleId) ?? null

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev
      setDailyCalendarCollapsed(next)
      return next
    })
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">Elegí el día</p>
          <p className="text-xs text-muted-foreground">
            {collapsed && selected
              ? cycleDayLabel(selected.period_start, selected.status)
              : subtitle}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 shrink-0 gap-1.5 text-xs"
          onClick={toggle}
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Mostrar calendario
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Minimizar
            </>
          )}
        </Button>
      </div>

      {collapsed ? (
        <select
          className="h-9 w-full max-w-sm rounded-md border border-input bg-background px-3 text-sm"
          value={selectedCycleId ?? ""}
          onChange={(e) => onSelectCycle(Number(e.target.value))}
        >
          {cycles.map((c) => (
            <option key={c.id} value={c.id}>
              {cycleDayLabel(c.period_start, c.status)}
            </option>
          ))}
        </select>
      ) : (
        <DailyCompensationCalendar
          cycles={cycles}
          selectedCycleId={selectedCycleId}
          paymentDueDayKeys={paymentDueDayKeys}
          onSelectCycle={onSelectCycle}
        />
      )}
    </div>
  )
}
