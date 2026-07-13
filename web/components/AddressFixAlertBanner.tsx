"use client"

import { useEffect, useState } from "react"
import { MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { isAddressCorrectionWindowOpen, type ActiveOrder } from "@/lib/active-order"

type Props = {
  orders: ActiveOrder[]
  onCorrect: (order: ActiveOrder) => void
}

function formatCountdown(deadlineIso: string): string {
  const ms = new Date(deadlineIso).getTime() - Date.now()
  if (ms <= 0) return "0:00"
  const totalSec = Math.ceil(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${min}:${sec.toString().padStart(2, "0")}`
}

export function AddressFixAlertBanner({ orders, onCorrect }: Props) {
  const pending = orders.filter((o) => o.status === "AWAITING_ADDRESS_FIX")
  const [, setTick] = useState(0)

  useEffect(() => {
    if (pending.length === 0) return
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [pending.length])

  if (pending.length === 0) return null

  const actionable = pending.filter((order) => isAddressCorrectionWindowOpen(order))
  const primary = actionable[0] ?? pending[0]
  const canCorrect = actionable.length > 0

  return (
    <div className="mx-5 mt-4 rounded-xl border-2 border-amber-400/70 bg-amber-50 px-4 py-3 text-amber-950 shadow-sm dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-50 sm:mx-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <MapPin className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">
              {!canCorrect
                ? pending.length === 1
                  ? `Venció la corrección de dirección del pedido #${primary.id}`
                  : `Vencieron ${pending.length} correcciones de dirección`
                : pending.length === 1
                ? `Corregí la dirección del pedido #${primary.id}`
                : `${pending.length} pedidos esperan corrección de dirección`}
            </p>
            <p className="mt-1 text-sm opacity-90">
              El repartidor no pudo entregar en la dirección actual.
              {canCorrect && primary.address_correction_deadline_at
                ? ` Tenés ${formatCountdown(primary.address_correction_deadline_at)} para actualizarla.`
                : " La ventana para actualizarla ya venció."}
            </p>
          </div>
        </div>
        {canCorrect ? (
          <Button type="button" size="sm" className="shrink-0 font-semibold" onClick={() => onCorrect(primary)}>
            Corregir dirección
          </Button>
        ) : null}
      </div>
    </div>
  )
}
