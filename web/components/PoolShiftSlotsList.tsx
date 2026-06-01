"use client"

import { useState } from "react"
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
  exceptionToFormState,
  formatDaysSummary,
  formatTime,
  groupToFormState,
  groupWeeklyShiftSlots,
  isShiftSlotActive,
} from "@/lib/pool-shift-slot-utils"
import { localDateMatchesDayFilter } from "@/lib/shift-event-labels"

type Props = {
  slots: ShiftSlotRow[]
  /** MONDAY…SUNDAY o ALL para mostrar todas las franjas. */
  dayFilter?: string | null
  editable?: boolean
  /** Ocultar el formulario de alta (p. ej. en tabs por día). */
  hideCreateForm?: boolean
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
  onUpdateGroup?: (group: WeeklySlotGroup, form: SlotFormState) => void
  onUpdateException?: (slot: ShiftSlotRow, form: SlotFormState) => void
  onCancelOccurrence?: (group: WeeklySlotGroup) => void
}

function SlotFormFields({
  form,
  onChange,
  busy,
  showDays = true,
  showLocalDate = false,
  onToggleDay,
  onSetDays,
}: {
  form: SlotFormState
  onChange: (form: SlotFormState) => void
  busy?: boolean
  showDays?: boolean
  showLocalDate?: boolean
  onToggleDay?: (day: string) => void
  onSetDays?: (days: string[]) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 w-full">
      {showDays && onToggleDay && onSetDays ? (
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
                  className="h-8 min-w-11 px-2 text-xs"
                  disabled={busy}
                  onClick={() => onToggleDay(d.value)}
                >
                  {d.label.slice(0, 3)}
                </Button>
              )
            })}
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" disabled={busy} onClick={() => onSetDays([...WEEKDAYS_MON_FRI])}>
              Lun–Vie
            </Button>
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" disabled={busy} onClick={() => onSetDays([...WEEKEND_VALUES])}>
              Fin de semana
            </Button>
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" disabled={busy} onClick={() => onSetDays([...WEEKDAY_VALUES])}>
              Todos
            </Button>
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" disabled={busy} onClick={() => onSetDays([])}>
              Ninguno
            </Button>
          </div>
        </div>
      ) : null}
      {showLocalDate ? (
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs">Fecha</Label>
          <Input
            type="date"
            value={form.localDate ?? ""}
            onChange={(e) => onChange({ ...form, localDate: e.target.value })}
            disabled={busy}
          />
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 sm:col-span-2">
        <div className="space-y-1">
          <Label className="text-xs">Nombre / etiqueta</Label>
          <Input
            value={form.label}
            onChange={(e) => onChange({ ...form, label: e.target.value })}
            placeholder="Ej. Motos fijo"
            disabled={busy}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Cupo motos</Label>
          <Input
            type="number"
            min={1}
            value={form.max}
            onChange={(e) => onChange({ ...form, max: e.target.value })}
            disabled={busy}
          />
        </div>
      </div>
      <div className="grid gap-3 grid-cols-2 sm:col-span-2">
        <div className="space-y-1">
          <Label className="text-xs">Desde</Label>
          <Input
            type="time"
            value={form.start}
            onChange={(e) => onChange({ ...form, start: e.target.value })}
            disabled={busy}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Hasta</Label>
          <Input
            type="time"
            value={form.end}
            onChange={(e) => onChange({ ...form, end: e.target.value })}
            disabled={busy}
          />
        </div>
      </div>
    </div>
  )
}

export default function PoolShiftSlotsList({
  slots,
  dayFilter = "ALL",
  editable = false,
  hideCreateForm = false,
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
  onUpdateGroup,
  onUpdateException,
  onCancelOccurrence,
}: Props) {
  const form = slotForm ?? defaultSlotForm()
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null)
  const [editingGroupForm, setEditingGroupForm] = useState<SlotFormState>(defaultSlotForm())
  const [editingSlotId, setEditingSlotId] = useState<number | null>(null)
  const [editingSlotForm, setEditingSlotForm] = useState<SlotFormState>(defaultSlotForm())

  const startEditGroup = (group: WeeklySlotGroup) => {
    setEditingGroupId(group.id)
    setEditingGroupForm(groupToFormState(group))
    setEditingSlotId(null)
  }

  const startEditException = (slot: ShiftSlotRow) => {
    setEditingSlotId(slot.id)
    setEditingSlotForm(exceptionToFormState(slot))
    setEditingGroupId(null)
  }

  const cancelEdit = () => {
    setEditingGroupId(null)
    setEditingSlotId(null)
  }

  const weeklyGroups = groupWeeklyShiftSlots(slots).filter((group) => {
    if (!dayFilter || dayFilter === "ALL") return true
    return group.slots.some((s) => s.day_of_week === dayFilter)
  })

  const exceptionSlots = slots
    .filter((s) => s.local_date)
    .filter((s) => localDateMatchesDayFilter(s.local_date!, dayFilter))

  const toggleEditGroupDay = (day: string) => {
    setEditingGroupForm((prev) => {
      const next = prev.days.includes(day) ? prev.days.filter((d) => d !== day) : [...prev.days, day]
      return { ...prev, days: next }
    })
  }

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
      ) : weeklyGroups.length === 0 && exceptionSlots.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin franjas para este día.</p>
      ) : (
        <ul className="space-y-1">
          {weeklyGroups.map((group) => {
            const paused = group.slots.every((s) => !isShiftSlotActive(s))
            const isEditing = editingGroupId === group.id
            return (
              <li
                key={group.id}
                className={`rounded-md px-1 py-2 text-sm ${paused ? "opacity-75" : ""}`}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Editar franja semanal
                    </p>
                    <SlotFormFields
                      form={editingGroupForm}
                      onChange={setEditingGroupForm}
                      busy={busy}
                      onToggleDay={toggleEditGroupDay}
                      onSetDays={(days) => setEditingGroupForm((prev) => ({ ...prev, days }))}
                    />
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          onUpdateGroup?.(group, editingGroupForm)
                          cancelEdit()
                        }}
                      >
                        Guardar cambios
                      </Button>
                      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={cancelEdit}>
                        Cancelar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                      <span className="font-medium">{group.label?.trim() || "Sin nombre"}</span>
                      <span className="text-muted-foreground">
                        {formatTime(group.start_time)}–{formatTime(group.end_time)}
                      </span>
                      <span className="text-muted-foreground">
                        · {formatDaysSummary(group.slots.map((s) => s.day_of_week!))}
                      </span>
                      <span className="text-muted-foreground">· cupo {group.max_motorcycles}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      {paused && (
                        <Badge variant="secondary" className="text-[10px] font-normal">
                          Pausada
                        </Badge>
                      )}
                      {editable && (
                        <div className="flex items-center gap-1">
                          <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs" disabled={busy} onClick={() => startEditGroup(group)}>
                            Editar
                          </Button>
                          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onToggleGroup?.(group.slots)}>
                            {paused ? "Reanudar" : "Pausar"}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs" disabled={busy} onClick={() => onCancelOccurrence?.(group)}>
                            Cancelar fecha
                          </Button>
                          <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs text-destructive hover:text-destructive" disabled={busy} onClick={() => onDeleteGroup?.(group)}>
                            Borrar
                          </Button>
                        </div>
                      )}
                    </span>
                  </div>
                )}
              </li>
            )
          })}
          {exceptionSlots.map((slot) => {
              const paused = !isShiftSlotActive(slot)
              const isEditing = editingSlotId === slot.id
              return (
                <li
                  key={slot.id}
                  className={`rounded-md border-l-2 border-dashed border-muted-foreground/30 px-2 py-2 text-sm ${
                    paused ? "opacity-75" : ""
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Editar excepción
                      </p>
                      <SlotFormFields
                        form={editingSlotForm}
                        onChange={setEditingSlotForm}
                        busy={busy}
                        showDays={false}
                        showLocalDate
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            onUpdateException?.(slot, editingSlotForm)
                            cancelEdit()
                          }}
                        >
                          Guardar cambios
                        </Button>
                        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={cancelEdit}>
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                        <span className="text-xs text-muted-foreground uppercase tracking-wide">Excepción</span>
                        <span className="font-medium">{slot.label?.trim() || "Sin nombre"}</span>
                        <span className="text-muted-foreground">
                          {new Date(slot.local_date! + "T12:00:00").toLocaleDateString("es-AR")}{" "}
                          {formatTime(slot.start_time)}–{formatTime(slot.end_time)}
                        </span>
                        <span className="text-muted-foreground">· cupo {slot.max_motorcycles}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {paused && (
                          <Badge variant="secondary" className="text-[10px] font-normal">
                            Pausada
                          </Badge>
                        )}
                        {editable && (
                          <div className="flex items-center gap-1">
                            <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs" disabled={busy} onClick={() => startEditException(slot)}>
                              Editar
                            </Button>
                            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onToggleSlot?.(slot)}>
                              {paused ? "Reanudar" : "Pausar"}
                            </Button>
                            <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs text-destructive hover:text-destructive" disabled={busy} onClick={() => onDeleteSlot?.(slot)}>
                              Borrar
                            </Button>
                          </div>
                        )}
                      </span>
                    </div>
                  )}
                </li>
              )
            })}
        </ul>
      )}
      {editable && onSlotFormChange && !hideCreateForm && (
        <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Nueva franja (plantilla semanal)
          </p>
          <SlotFormFields
            form={form}
            onChange={onSlotFormChange}
            busy={busy}
            onToggleDay={(day) => onToggleFormDay?.(day)}
            onSetDays={(days) => onSetFormDays?.(days)}
          />
          <Button type="button" size="sm" disabled={busy || form.days.length === 0} onClick={() => onCreate?.()}>
            Agregar franja
            {form.days.length > 0 ? ` (${form.days.length} día${form.days.length === 1 ? "" : "s"})` : ""}
          </Button>
        </div>
      )}
    </section>
  )
}
