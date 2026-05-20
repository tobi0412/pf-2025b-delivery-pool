"use client"

import { useCallback, useState } from "react"
import PoolShiftSlotsList from "@/components/PoolShiftSlotsList"
import {
  WEEKDAY_VALUES,
  type ShiftSlotRow,
  type SlotFormState,
  type WeeklySlotGroup,
  dayLabel,
  defaultSlotForm,
  formatDaysSummary,
  formatTime,
  isShiftSlotActive,
  parseApiError,
} from "@/lib/pool-shift-slot-utils"

type Props = {
  poolId: number
  slots: ShiftSlotRow[]
  onSlotsChange: (slots: ShiftSlotRow[]) => void
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onError: (message: string) => void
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
    if (slotForm.days.length === 0) {
      onError("Marcá al menos un día para la franja.")
      return
    }
    if (!slotForm.start || !slotForm.end) {
      onError("Horario de inicio y fin obligatorios.")
      return
    }
    const max = Number(slotForm.max)
    if (!Number.isFinite(max) || max < 1) {
      onError("Cupo de motos debe ser al menos 1.")
      return
    }
    setBusy(true)
    onError("")
    try {
      const startTime = slotForm.start.length === 5 ? `${slotForm.start}:00` : slotForm.start
      const endTime = slotForm.end.length === 5 ? `${slotForm.end}:00` : slotForm.end
      const label = slotForm.label.trim() || null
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
          onError(await res.text())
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
        `¿Borrar la franja del ${label} (${formatTime(slot.start_time)}–${formatTime(slot.end_time)})? No se puede deshacer.`,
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
    if (
      !confirm(
        `¿Borrar la franja ${formatTime(group.start_time)}–${formatTime(group.end_time)} (${days})? Se eliminan todos los días configurados.`,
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
    <PoolShiftSlotsList
      slots={slots}
      editable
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
    />
  )
}
