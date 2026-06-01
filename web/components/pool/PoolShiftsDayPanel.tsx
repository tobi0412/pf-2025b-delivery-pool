"use client"

import { Tabs, TabsContent } from "@/components/ui/tabs"
import PoolShiftSlotsList from "@/components/PoolShiftSlotsList"
import {
  PoolSectionTitle,
  PoolTabsList,
  PoolTabsTrigger,
  poolListClass,
  poolListRowClass,
  poolSectionClass,
} from "@/components/pool/pool-ui"
import { DAY_OPTIONS, formatTime, type ShiftSlotRow } from "@/lib/pool-shift-slot-utils"
import { serviceDateMatchesDayFilter, shiftEventLabel } from "@/lib/shift-event-labels"
import type { ShiftHistoryRow, ShiftReservationRow } from "@/components/PoolWorkspace"
import { Clock } from "lucide-react"
import { Separator } from "@/components/ui/separator"

const DAY_TABS = [
  { value: "ALL", label: "Todos" },
  ...DAY_OPTIONS.map((d) => ({ value: d.value, label: d.label.slice(0, 3) })),
]

type PoolShiftsDayPanelProps = {
  shiftSlots: ShiftSlotRow[]
  shiftBookings: ShiftReservationRow[]
  shiftHistory: ShiftHistoryRow[]
}

export default function PoolShiftsDayPanel({
  shiftSlots,
  shiftBookings,
  shiftHistory,
}: PoolShiftsDayPanelProps) {
  return (
    <Tabs defaultValue="ALL" className="gap-4">
      <PoolTabsList className="gap-0.5">
        {DAY_TABS.map((day) => (
          <PoolTabsTrigger key={day.value} value={day.value} className="px-2.5 py-1.5 text-xs">
            {day.label}
          </PoolTabsTrigger>
        ))}
      </PoolTabsList>

      {DAY_TABS.map((day) => {
        const bookings = shiftBookings.filter((b) =>
          day.value === "ALL" || b.day_of_week === day.value,
        )
        const history = shiftHistory.filter((e) =>
          serviceDateMatchesDayFilter(e.service_date, day.value),
        )

        return (
          <TabsContent key={day.value} value={day.value} className="mt-0 space-y-6">
            <PoolShiftSlotsList slots={shiftSlots} dayFilter={day.value} />

            <div className={poolSectionClass}>
              <PoolSectionTitle icon={Clock}>Suscripciones semanales</PoolSectionTitle>
              <Separator />
              {bookings.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin reservas activas para este día.</p>
              ) : (
                <ul className={`${poolListClass} max-h-72 overflow-y-auto`}>
                  {bookings.map((b) => (
                    <li key={b.id} className={`${poolListRowClass} flex-wrap`}>
                      <span>
                        <span className="font-semibold">{b.rider_name}</span>
                        {" · "}
                        {b.day_of_week ? DAY_OPTIONS.find((option) => option.value === b.day_of_week)?.label : "Puntual"}{" "}
                        {formatTime(b.start_time)}–{formatTime(b.end_time)}
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          b.checked_in
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-foreground"
                        }`}
                      >
                        {b.checked_in ? "En curso" : "Suscripto"}
                        {b.checked_in_at ? " · check-in ✓" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={poolSectionClass}>
              <PoolSectionTitle icon={Clock}>Historial reciente</PoolSectionTitle>
              <Separator />
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin eventos en el período para este día.</p>
              ) : (
                <ul className={`${poolListClass} max-h-72 overflow-y-auto`}>
                  {history.map((e) => (
                    <li key={e.id} className={`${poolListRowClass} flex-wrap`}>
                      <span>
                        <span className="font-semibold">{e.rider_name}</span>
                        {" · "}
                        {new Date(`${e.service_date}T12:00:00`).toLocaleDateString("es-AR")}{" "}
                        {formatTime(e.start_time)}–{formatTime(e.end_time)}
                      </span>
                      <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-foreground">
                        {shiftEventLabel(e.event_type)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </TabsContent>
        )
      })}
    </Tabs>
  )
}
