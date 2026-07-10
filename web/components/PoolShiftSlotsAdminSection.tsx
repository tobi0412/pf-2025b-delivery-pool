"use client"

import { useCallback, useState } from "react"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import PoolShiftSlotsList from "@/components/PoolShiftSlotsList"
import { PoolTabsList, PoolTabsTrigger } from "@/components/pool/pool-ui"
import { DAY_OPTIONS, WEEKDAY_VALUES, type ShiftSlotRow, type SlotFormState, type WeeklySlotGroup, dayLabel, defaultSlotForm, formatDaysSummary, formatTime, isShiftSlotActive, parseApiError } from "@/lib/pool-shift-slot-utils"

type Props = {
  poolId: number
  slots: ShiftSlotRow[]
  onSlotsChange: (slots: ShiftSlotRow[]) => void
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onError: (message: string) => void
}

function normalizeTimes(form: SlotFormState) {
  const startTime = form.start.length === 5 ? `${form.start}:00` : form.start
  const endTime = form.end.length === 5 ? `${form.end}:00` : form.end
  const label = form.label.trim() || null
  const max = Number(form.max)
  return { startTime, endTime, label, max }
}

function validateSlotForm(form: SlotFormState, requireDays: boolean): string | null {
  if (requireDays && form.days.length === 0) {
    return "Marcá al menos un día para la franja."
  }
  if (!form.start || !form.end) {
    return "Horario de inicio y fin obligatorios."
  }
  const max = Number(form.max)
  if (!Number.isFinite(max) || max < 1) {
    return "Cupo de motos debe ser al menos 1."
  }
  if (form.localDate !== undefined && !form.localDate) {
    return "La fecha es obligatoria."
  }
  return null
}

export default function PoolShiftSlotsAdminSection({
  poolId,
  slots,
  onSlotsChange,
  authFetch,
  onError,
}: Props) {
  const [busy, setBusy] = useState(false)
  const [slotForm, setSlotForm] = useState<SlotFormState>(defaultSlotForm())
  const [extraForm, setExtraForm] = useState<SlotFormState>({
    ...defaultSlotForm(),
    days: [],
    localDate: "",
  })

  const loadShiftSlots = useCallback(async () => {
    const sr = await authFetch(`/api/pools/${poolId}/shift-slots`)
    if (sr.ok) {
      onSlotsChange(await sr.json())
    }
  }, [authFetch, onSlotsChange, poolId])

  const toggleFormDay = (day: string) => {
    setSlotForm((prev) => {
      const next = prev.days.includes(day) ? prev.days.filter((d) => d !== day) : [...prev.days, day]
      return { ...prev, days: next }
    })
  }

  const handleCreate = async () => {
    const validationError = validateSlotForm(slotForm, true)
    if (validationError) {
      onError(validationError)
      return
    }
    const { startTime, endTime, label, max } = normalizeTimes(slotForm)
    setBusy(true)
    onError("")
    try {
      const sortedDays = [...slotForm.days].sort(
        (a, b) =>
          WEEKDAY_VALUES.indexOf(a as (typeof WEEKDAY_VALUES)[number]) -
          WEEKDAY_VALUES.indexOf(b as (typeof WEEKDAY_VALUES)[number]),
      )
      for (const day of sortedDays) {
        const res = await authFetch(`/api/pools/${poolId}/shift-slots`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            day_of_week: day,
            start_time: startTime,
            end_time: endTime,
            label,
            max_motorcycles: max,
            active: true,
          }),
        })
        if (!res.ok) {
          onError(await parseApiError(res, "No se pudo crear la franja"))
          return
        }
      }
      setSlotForm({ ...defaultSlotForm(), days: [...slotForm.days] })
      await loadShiftSlots()
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleCreateExtra = async () => {
    const validationError = validateSlotForm(extraForm, false)
    if (validationError || !extraForm.localDate) {
      onError(validationError ?? "La fecha es obligatoria.")
      return
    }
    const { startTime, endTime, label, max } = normalizeTimes(extraForm)
    setBusy(true)
    onError("")
    try {
      const res = await authFetch(`/api/pools/${poolId}/shift-slots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          local_date: extraForm.localDate,
          start_time: startTime,
          end_time: endTime,
          label,
          max_motorcycles: max,
          active: true,
        }),
      })
      if (!res.ok) {
        onError(await parseApiError(res, "No se pudo crear la franja extraordinaria"))
        return
      }
      setExtraForm({ ...defaultSlotForm(), days: [], localDate: "" })
      await loadShiftSlots()
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleCancelOccurrence = async (group: WeeklySlotGroup) => {
    const serviceDate = prompt("Fecha a cancelar (AAAA-MM-DD). Debe avisarse con 48 h de anticipación.")
    if (!serviceDate) return
    const date = new Date(`${serviceDate}T12:00:00`)
    const days = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"]
    const slot = group.slots.find((candidate) => candidate.day_of_week === days[date.getDay()])
    if (!slot) {
      onError("La fecha elegida no corresponde a esta franja semanal.")
      return
    }
    setBusy(true)
    onError("")
    try {
      const res = await authFetch(`/api/shift-slots/${slot.id}/exceptions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service_date: serviceDate, cancelled: true }),
      })
      if (!res.ok) {
        onError(await parseApiError(res, "No se pudo cancelar la ocurrencia"))
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleUpdateGroup = async (group: WeeklySlotGroup, form: SlotFormState) => {
    const validationError = validateSlotForm(form, true)
    if (validationError) {
      onError(validationError)
      return
    }
    const { startTime, endTime, label, max } = normalizeTimes(form)
    const currentByDay = new Map(group.slots.map((slot) => [slot.day_of_week!, slot]))
    const nextDays = new Set(form.days)

    setBusy(true)
    onError("")
    try {
      for (const slot of group.slots) {
        if (!nextDays.has(slot.day_of_week!)) {
          const res = await authFetch(`/api/shift-slots/${slot.id}`, { method: "DELETE" })
          if (!res.ok) {
            onError(await parseApiError(res, "No se pudo quitar un día de la franja"))
            return
          }
        }
      }

      const sortedDays = [...form.days].sort(
        (a, b) =>
          WEEKDAY_VALUES.indexOf(a as (typeof WEEKDAY_VALUES)[number]) -
          WEEKDAY_VALUES.indexOf(b as (typeof WEEKDAY_VALUES)[number]),
      )

      for (const day of sortedDays) {
        const existing = currentByDay.get(day)
        if (existing) {
          const res = await authFetch(`/api/shift-slots/${existing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              start_time: startTime,
              end_time: endTime,
              label: label ?? "",
              max_motorcycles: max,
            }),
          })
          if (!res.ok) {
            onError(await parseApiError(res, "No se pudo actualizar la franja"))
            return
          }
        } else {
          const res = await authFetch(`/api/pools/${poolId}/shift-slots`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              day_of_week: day,
              start_time: startTime,
              end_time: endTime,
              label,
              max_motorcycles: max,
              active: group.slots.every((s) => isShiftSlotActive(s)),
            }),
          })
          if (!res.ok) {
            onError(await parseApiError(res, "No se pudo agregar un día a la franja"))
            return
          }
        }
      }

      await loadShiftSlots()
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleUpdateException = async (slot: ShiftSlotRow, form: SlotFormState) => {
    const validationError = validateSlotForm(form, false)
    if (validationError) {
      onError(validationError)
      return
    }
    const { startTime, endTime, label, max } = normalizeTimes(form)
    setBusy(true)
    onError("")
    try {
      const res = await authFetch(`/api/shift-slots/${slot.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          local_date: form.localDate,
          start_time: startTime,
          end_time: endTime,
          label: label ?? "",
          max_motorcycles: max,
        }),
      })
      if (!res.ok) {
        onError(await parseApiError(res, "No se pudo actualizar la excepción"))
        return
      }
      await loadShiftSlots()
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleToggleGroup = async (groupSlots: ShiftSlotRow[]) => {
    const activateAll = groupSlots.some((s) => !isShiftSlotActive(s))
    setBusy(true)
    onError("")
    try {
      for (const slot of groupSlots) {
        if (isShiftSlotActive(slot) === activateAll) continue
        const res = await authFetch(`/api/shift-slots/${slot.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: activateAll }),
        })
        if (!res.ok) {
          onError(await parseApiError(res, "No se pudo actualizar la franja"))
          return
        }
      }
      await loadShiftSlots()
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleToggleSlot = async (slot: ShiftSlotRow) => {
    setBusy(true)
    onError("")
    try {
      const res = await authFetch(`/api/shift-slots/${slot.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !isShiftSlotActive(slot) }),
      })
      if (!res.ok) {
        onError(await parseApiError(res, "No se pudo actualizar la franja"))
        return
      }
      await loadShiftSlots()
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteSlot = async (slot: ShiftSlotRow) => {
    const label = slot.local_date
      ? new Date(slot.local_date + "T12:00:00").toLocaleDateString("es-AR")
      : dayLabel(slot.day_of_week)
    if (
      !confirm(
        `¿Desactivar la franja del ${label} (${formatTime(slot.start_time)}–${formatTime(slot.end_time)})? El historial se conserva.`,
      )
    ) {
      return
    }
    setBusy(true)
    onError("")
    try {
      const res = await authFetch(`/api/shift-slots/${slot.id}`, { method: "DELETE" })
      if (!res.ok) {
        onError(await parseApiError(res, "No se pudo borrar la franja"))
        return
      }
      await loadShiftSlots()
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteGroup = async (group: WeeklySlotGroup) => {
    const days = formatDaysSummary(group.slots.map((s) => s.day_of_week!))
    const name = group.label?.trim() || "Sin nombre"
    if (
      !confirm(
        `¿Desactivar la franja "${name}" (${formatTime(group.start_time)}–${formatTime(group.end_time)}, ${days})? El historial se conserva.`,
      )
    ) {
      return
    }
    setBusy(true)
    onError("")
    try {
      for (const slot of group.slots) {
        const res = await authFetch(`/api/shift-slots/${slot.id}`, { method: "DELETE" })
        if (!res.ok) {
          onError(await parseApiError(res, "No se pudo borrar la franja"))
          return
        }
      }
      await loadShiftSlots()
    } catch (e) {
      onError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
    <Tabs defaultValue="ALL" className="gap-4">
      <PoolTabsList className="gap-0.5">
        <PoolTabsTrigger value="ALL" className="px-2.5 py-1.5 text-xs">
          Todos
        </PoolTabsTrigger>
        {DAY_OPTIONS.map((d) => (
          <PoolTabsTrigger key={d.value} value={d.value} className="px-2.5 py-1.5 text-xs">
            {d.label.slice(0, 3)}
          </PoolTabsTrigger>
        ))}
      </PoolTabsList>

      {[ { value: "ALL", label: "Todos" }, ...DAY_OPTIONS.map((d) => ({ value: d.value, label: d.label })) ].map(
        (day) => (
          <TabsContent key={day.value} value={day.value} className="mt-0">
            <PoolShiftSlotsList
              slots={slots}
              dayFilter={day.value}
              editable
              hideCreateForm={day.value !== "ALL"}
              busy={busy}
              slotForm={slotForm}
              onSlotFormChange={setSlotForm}
              onToggleFormDay={toggleFormDay}
              onSetFormDays={(days) => setSlotForm((prev) => ({ ...prev, days }))}
              onCreate={() => void handleCreate()}
              onToggleGroup={(g) => void handleToggleGroup(g)}
              onToggleSlot={(s) => void handleToggleSlot(s)}
              onDeleteGroup={(g) => void handleDeleteGroup(g)}
              onDeleteSlot={(s) => void handleDeleteSlot(s)}
              onUpdateGroup={(g, form) => void handleUpdateGroup(g, form)}
              onUpdateException={(s, form) => void handleUpdateException(s, form)}
              onCancelOccurrence={(group) => void handleCancelOccurrence(group)}
            />
          </TabsContent>
        ),
      )}
    </Tabs>
      <section className="space-y-3 rounded-lg border border-dashed p-4">
        <p className="text-sm font-semibold">Franja extraordinaria por fecha</p>
        <p className="text-xs text-muted-foreground">Se crea únicamente para ese día. Requiere 48 h de anticipación.</p>
        <div className="grid gap-3 sm:grid-cols-4">
          <input aria-label="Fecha extraordinaria" className="rounded-md border bg-background px-3 py-2 text-sm" type="date" value={extraForm.localDate} onChange={(e) => setExtraForm({ ...extraForm, localDate: e.target.value })} />
          <input aria-label="Hora de inicio extraordinaria" className="rounded-md border bg-background px-3 py-2 text-sm" type="time" value={extraForm.start} onChange={(e) => setExtraForm({ ...extraForm, start: e.target.value })} />
          <input aria-label="Hora de fin extraordinaria" className="rounded-md border bg-background px-3 py-2 text-sm" type="time" value={extraForm.end} onChange={(e) => setExtraForm({ ...extraForm, end: e.target.value })} />
          <button type="button" className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busy} onClick={() => void handleCreateExtra()}>
            Crear extraordinaria
          </button>
        </div>
      </section>
    </div>
  )
}
