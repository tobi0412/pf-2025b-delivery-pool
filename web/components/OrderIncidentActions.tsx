"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertTriangle, CheckCircle2, Clock, MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { isAddressCorrectionWindowOpen, type ActiveOrder } from "@/lib/active-order"
import { cn } from "@/lib/utils"

type Props = {
  order: ActiveOrder
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onUpdated: () => void | Promise<void>
  onCorrectAddress?: () => void
}

function formatCountdown(deadlineIso: string): string {
  const ms = new Date(deadlineIso).getTime() - Date.now()
  if (ms <= 0) return "0:00"
  const totalSec = Math.ceil(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${min}:${sec.toString().padStart(2, "0")}`
}

export function OrderIncidentActions({ order, authFetch, onUpdated, onCorrectAddress }: Props) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [countdown, setCountdown] = useState("")

  const deadline =
    order.address_correction_deadline_at ??
    order.merchant_remediation_deadline_at ??
    order.merchant_closed_confirm_deadline_at

  useEffect(() => {
    if (!deadline) return
    const tick = () => setCountdown(formatCountdown(deadline))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [deadline])

  const bannerText = useMemo(() => {
    if (order.status === "AWAITING_ADDRESS_FIX") {
      if (!isAddressCorrectionWindowOpen(order)) {
        return "Dirección incorrecta — ventana de corrección vencida"
      }
      return `Dirección incorrecta — corregí en ${countdown || "…"} min`
    }
    if (order.status === "AWAITING_MERCHANT_REMEDIATION") {
      return `Pedido dañado — confirmá reemplazo en ${countdown || "…"} min`
    }
    if (order.status === "AWAITING_MERCHANT_CLOSED_CONFIRM") {
      return `Repartidor reportó local cerrado — confirmá en ${countdown || "…"} min`
    }
    if (order.status === "RETURNING") {
      return `Esperando devolución del pedido #${order.id}`
    }
    return null
  }, [countdown, order])

  const confirmReturnLabel =
    order.incident_code === "RIDER_EMERGENCY"
      ? "Confirmar devolución y reencolar"
      : "Confirmar recepción"

  const confirmReturn = useCallback(async () => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await authFetch(`/api/orders/${order.id}/confirm-return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      if (!res.ok) throw new Error(`Error ${res.status}`)
      await onUpdated()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo confirmar la devolución")
    } finally {
      setSubmitting(false)
    }
  }, [authFetch, onUpdated, order.id])

  const confirmRemediation = useCallback(async () => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await authFetch(`/api/orders/${order.id}/confirm-remediation`, {
        method: "POST",
      })
      if (!res.ok) throw new Error(`Error ${res.status}`)
      await onUpdated()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo confirmar el reemplazo")
    } finally {
      setSubmitting(false)
    }
  }, [authFetch, onUpdated, order.id])

  const confirmMerchantOpen = useCallback(async () => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await authFetch(`/api/orders/${order.id}/confirm-merchant-open`, {
        method: "POST",
      })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || `Error ${res.status}`)
      }
      await onUpdated()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo confirmar apertura")
    } finally {
      setSubmitting(false)
    }
  }, [authFetch, onUpdated, order.id])

  const confirmMerchantClosed = useCallback(async () => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await authFetch(`/api/orders/${order.id}/confirm-merchant-closed`, {
        method: "POST",
      })
      if (!res.ok) throw new Error(`Error ${res.status}`)
      await onUpdated()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo confirmar cierre")
    } finally {
      setSubmitting(false)
    }
  }, [authFetch, onUpdated, order.id])

  if (!bannerText) return null

  return (
    <>
      <div
        className={cn(
          "mb-2 flex flex-col gap-2 rounded-lg border px-3 py-2 text-sm",
          order.status === "RETURNING"
            ? "border-orange-300/60 bg-orange-50/80 text-orange-950 dark:border-orange-500/30 dark:bg-orange-950/30 dark:text-orange-100"
            : "border-amber-300/60 bg-amber-50/80 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-100",
        )}
      >
        <div className="flex items-start gap-2">
          {order.status === "RETURNING" ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-medium">{bannerText}</p>
            {order.incident_label ? (
              <p className="text-xs opacity-80">Motivo: {order.incident_label}</p>
            ) : null}
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pl-6">
          {order.status === "AWAITING_ADDRESS_FIX" && isAddressCorrectionWindowOpen(order) ? (
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={() => onCorrectAddress?.()}
            >
              <MapPin className="mr-1 h-3.5 w-3.5" />
              Corregir dirección
            </Button>
          ) : null}
          {order.status === "AWAITING_MERCHANT_REMEDIATION" ? (
            <Button type="button" size="sm" disabled={submitting} onClick={() => void confirmRemediation()}>
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
              Pedido reemplazado — listo
            </Button>
          ) : null}
          {order.status === "AWAITING_MERCHANT_CLOSED_CONFIRM" ? (
            <>
              <Button type="button" size="sm" disabled={submitting} onClick={() => void confirmMerchantOpen()}>
                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                Estamos abiertos
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={submitting}
                onClick={() => void confirmMerchantClosed()}
              >
                Confirmar cierre
              </Button>
            </>
          ) : null}
          {order.status === "RETURNING" ? (
            <Button type="button" size="sm" disabled={submitting} onClick={() => void confirmReturn()}>
              {confirmReturnLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </>
  )
}
