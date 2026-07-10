"use client"

import { useCallback, useEffect, useReducer } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import WhatsAppContactButton from "@/components/WhatsAppContactButton"
import {
  cashSettlementsPendingDataReducer,
  cashSettlementsPendingUiReducer,
  initialCashSettlementsPendingDataState,
  initialCashSettlementsPendingUiState,
  type CashSettlementRow,
} from "@/components/cash-settlements-pending-section-state"

export type { CashSettlementRow }

type Props = {
  poolId?: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  readOnly?: boolean
  onAction?: (message: string) => void
}

export default function CashSettlementsPendingSection({
  poolId,
  authFetch,
  readOnly = false,
  onAction,
}: Props) {
  const [data, dispatchData] = useReducer(
    cashSettlementsPendingDataReducer,
    initialCashSettlementsPendingDataState,
  )
  const [ui, dispatchUi] = useReducer(cashSettlementsPendingUiReducer, initialCashSettlementsPendingUiState)

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      dispatchData({ type: "load_start" })
    }
    try {
      const path =
        poolId != null
          ? `/api/pools/${poolId}/cash-settlements/pending`
          : "/api/payments/cash-settlements/pending"
      const res = await authFetch(path)
      if (!res.ok) {
        throw new Error(`Error ${res.status}`)
      }
      dispatchData({
        type: "load_success",
        items: await res.json(),
        clearError: opts?.silent,
      })
    } catch (e) {
      if (!opts?.silent) {
        dispatchData({
          type: "set_error",
          error: e instanceof Error ? e.message : "No se pudieron cargar rendiciones",
        })
      }
    } finally {
      if (!opts?.silent) dispatchData({ type: "load_end" })
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const timer = setInterval(() => void load({ silent: true }), 15_000)
    return () => clearInterval(timer)
  }, [load])

  const confirmOne = async (id: number) => {
    dispatchData({ type: "set_busy_id", busyId: id })
    try {
      const res = await authFetch(`/api/payments/cash-settlements/${id}/confirm`, {
        method: "POST",
      })
      if (!res.ok) {
        const body = await res.text()
        throw new Error(body || `Error ${res.status}`)
      }
      onAction?.("Rendición confirmada")
      await load()
    } catch (e) {
      onAction?.(e instanceof Error ? e.message : "No se pudo confirmar")
    } finally {
      dispatchData({ type: "set_busy_id", busyId: null })
    }
  }

  const rejectOne = async () => {
    if (!ui.rejectTarget) return
    dispatchData({ type: "set_busy_id", busyId: ui.rejectTarget.id })
    try {
      const res = await authFetch(`/api/payments/cash-settlements/${ui.rejectTarget.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: ui.rejectReason.trim() || null }),
      })
      if (!res.ok) {
        const body = await res.text()
        throw new Error(body || `Error ${res.status}`)
      }
      onAction?.("Rendición rechazada")
      dispatchUi({ type: "close_reject" })
      await load()
    } catch (e) {
      onAction?.(e instanceof Error ? e.message : "No se pudo rechazar")
    } finally {
      dispatchData({ type: "set_busy_id", busyId: null })
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <div>
        <h3 className="text-lg font-semibold">Rendiciones de efectivo pendientes</h3>
        <p className="text-sm text-muted-foreground">
          Confirmá cuando el repartidor entregue el efectivo en tu local.
        </p>
      </div>
      {data.loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {data.error && <p className="text-sm text-destructive">{data.error}</p>}
      {!data.loading && !data.error && data.items.length === 0 && (
        <p className="text-sm text-muted-foreground">No hay rendiciones pendientes.</p>
      )}
      {!data.loading && data.items.length > 0 && (
        <ul className="space-y-3">
          {data.items.map((item) => (
            <li key={item.id} className="rounded border p-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {item.rider_name ?? `Repartidor #${item.rider_id}`}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    ${Number(item.amount).toLocaleString("es-AR")} ·{" "}
                    {new Date(item.created_at).toLocaleString("es-AR")}
                  </p>
                  {item.business_name && poolId != null ? (
                    <p className="text-xs text-muted-foreground">Local: {item.business_name}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <WhatsAppContactButton
                    phone={item.rider_phone}
                    message={`Hola ${item.rider_name ?? "repartidor"}, te escribo por la rendición de efectivo en DeliveryPool.`}
                  />
                {!readOnly && (
                  <>
                    <Button
                      size="sm"
                      disabled={data.busyId === item.id}
                      onClick={() => void confirmOne(item.id)}
                    >
                      Confirmar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={data.busyId === item.id}
                      onClick={() => dispatchUi({ type: "open_reject", target: item })}
                    >
                      Rechazar
                    </Button>
                  </>
                )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={ui.rejectTarget != null} onOpenChange={(open) => !open && dispatchUi({ type: "close_reject" })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rechazar rendición</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder="Motivo (opcional)"
            value={ui.rejectReason}
            onChange={(e) => dispatchUi({ type: "set_reject_reason", reason: e.target.value })}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => dispatchUi({ type: "close_reject" })}>
              Cancelar
            </Button>
            <Button disabled={data.busyId != null} onClick={() => void rejectOne()}>
              Rechazar rendición
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
