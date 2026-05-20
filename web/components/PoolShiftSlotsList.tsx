"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Clock } from "lucide-react"
import {
  DAY_OPTIONS,
  WEEKDAY_VALUES,
  WEEKDAYS_MON_FRI,
  WEEKEND_VALUES,
  type ShiftSlotRow,
  type SlotFormState,
  type WeeklySlotGroup,
  defaultSlotForm,
  formatDaysSummary,
  formatTime,
  groupWeeklyShiftSlots,
  isShiftSlotActive,
} from "@/lib/pool-shift-slot-utils"

type Props = {
  slots: ShiftSlotRow[]
  editable?: boolean
  busy?: boolean
  slotForm?: SlotFormState
  onSlotFormChange?: (form: SlotFormState) => void
  onToggleFormDay?: (day: string) => void
  onSetFormDays?: (days: string[]) => void
  onCreate?: () => void
  onToggleGroup?: (slots: ShiftSlotRow[]) => void
  onToggleSlot?: (slot: ShiftSlotRow) => void
  onDeleteGroup?: (group: WeeklySlotGroup) => void
  onDeleteSlot?: (slot: ShiftSlotRow) => void
}

export default function PoolShiftSlotsList({
  slots,
  editable = false,
  busy = false,
  slotForm,
  onSlotFormChange,
  onToggleFormDay,
  onSetFormDays,
  onCreate,
  onToggleGroup,
  onToggleSlot,
  onDeleteGroup,
  onDeleteSlot,
}: Props) {
  const form = slotForm ?? defaultSlotForm()

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Clock className="h-4 w-4 text-muted-foreground" />
        Franjas de turno
      </div>
      <Separator />
      {slots.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Sin franjas cargadas{editable ? " — creá la primera abajo." : "."}
        </p>
      ) : (
        <ul className="space-y-2">
          {groupWeeklyShiftSlots(slots).map((group) => {
            const paused = group.slots.every((s) => !isShiftSlotActive(s))
            return (
              <li
                key={`${group.start_time}-${group.end_time}-${group.label ?? ""}-${group.max_motorcycles}-${paused}`}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${
                  paused ? "bg-muted/30 opacity-75" : "bg-muted/50"
                }`}
              >
                <span>
                  {formatTime(group.start_time)}–{formatTime(group.end_time)}
                  {group.label ? <span className="text-muted-foreground"> · {group.label}</span> : null}
                  <span className="text-muted-foreground">
                    {" "}
                    · {formatDaysSummary(group.slots.map((s) => s.day_of_week!))}
                  </span>
                  <span className="text-muted-foreground"> · cupo {group.max_motorcycles}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {paused && (
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      Pausada
                    </Badge>
                  )}
                  {editable && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => onToggleGroup?.(group.slots)}
                      >
                        {paused ? "Reanudar" : "Pausar"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                        disabled={busy}
                        onClick={() => onDeleteGroup?.(group)}
                      >
                        Borrar
                      </Button>
                    </div>
                  )}
                </span>
              </li>
            )
          })}
          {slots
            .filter((s) => s.local_date)
            .map((slot) => {
              const paused = !isShiftSlotActive(slot)
              return (
                <li
                  key={slot.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm border border-dashed ${
                    paused
                      ? "border-muted-foreground/30 bg-muted/30 opacity-75"
                      : "border-muted-foreground/30 bg-muted/50"
                  }`}
                >
                  <span>
                    <span className="text-xs text-muted-foreground uppercase tracking-wide mr-1">
                      Excepción
                    </span>
                    {new Date(slot.local_date! + "T12:00:00").toLocaleDateString("es-AR")}{" "}
                    {formatTime(slot.start_time)}–{formatTime(slot.end_time)}
                    {slot.label ? <span className="text-muted-foreground"> · {slot.label}</span> : null}
                    <span className="text-muted-foreground"> · cupo {slot.max_motorcycles}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {paused && (
                      <Badge variant="secondary" className="text-[10px] font-normal">
                        Pausada
                      </Badge>
                    )}
                    {editable && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => onToggleSlot?.(slot)}
                        >
                          {paused ? "Reanudar" : "Pausar"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                          disabled={busy}
                          onClick={() => onDeleteSlot?.(slot)}
                        >
                          Borrar
                        </Button>
                      </div>
                    )}
                  </span>
                </li>
              )
            })}
        </ul>
      )}
      {editable && onSlotFormChange && (
        <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Nueva franja (plantilla semanal)
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label className="text-xs">Días</Label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_OPTIONS.map((d) => {
                  const selected = form.days.includes(d.value)
                  return (
                    <Button
                      key={d.value}
                      type="button"
                      size="sm"
                      variant={selected ? "default" : "outline"}
                      className="h-8 min-w-[2.75rem] px-2 text-xs"
                      disabled={busy}
                      onClick={() => onToggleFormDay?.(d.value)}
                    >
                      {d.label.slice(0, 3)}
                    </Button>
                  )
                })}
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={busy}
                  onClick={() => onSetFormDays?.([...WEEKDAYS_MON_FRI])}
                >
                  Lun–Vie
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={busy}
                  onClick={() => onSetFormDays?.([...WEEKEND_VALUES])}
                >
                  Fin de semana
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={busy}
                  onClick={() => onSetFormDays?.([...WEEKDAY_VALUES])}
                >
                  Todos
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={busy}
                  onClick={() => onSetFormDays?.([])}
                >
                  Ninguno
                </Button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 sm:col-span-2">
              <div className="space-y-1">
                <Label className="text-xs">Etiqueta (opcional)</Label>
                <Input
                  value={form.label}
                  onChange={(e) => onSlotFormChange({ ...form, label: e.target.value })}
                  placeholder="Ej. Almuerzo"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Cupo motos</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.max}
                  onChange={(e) => onSlotFormChange({ ...form, max: e.target.value })}
                />
              </div>
            </div>
            <div className="grid gap-3 grid-cols-2 sm:col-span-2">
              <div className="space-y-1">
                <Label className="text-xs">Desde</Label>
                <Input
                  type="time"
                  value={form.start}
                  onChange={(e) => onSlotFormChange({ ...form, start: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Hasta</Label>
                <Input
                  type="time"
                  value={form.end}
                  onChange={(e) => onSlotFormChange({ ...form, end: e.target.value })}
                />
              </div>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={busy || form.days.length === 0}
            onClick={() => onCreate?.()}
          >
            Agregar franja
            {form.days.length > 0
              ? ` (${form.days.length} día${form.days.length === 1 ? "" : "s"})`
              : ""}
          </Button>
        </div>
      )}
    </section>
  )
}
