"use client"

import { useCallback, useEffect, useState } from "react"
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

export type CashSettlementRow = {
  id: number
  rider_id: number | null
  rider_name: string | null
  rider_phone?: string | null
  business_id: number | null
  business_name: string | null
  business_phone?: string | null
  amount: number
  status: "PENDING" | "CONFIRMED" | "REJECTED"
  created_at: string
  confirmed_at: string | null
  rejected_at: string | null
  rejection_reason: string | null
}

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
  const [items, setItems] = useState<CashSettlementRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [rejectTarget, setRejectTarget] = useState<CashSettlementRow | null>(null)
  const [rejectReason, setRejectReason] = useState("")

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoading(true)
      setError(null)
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
      setItems(await res.json())
      if (opts?.silent) setError(null)
    } catch (e) {
      if (!opts?.silent) {
        setError(e instanceof Error ? e.message : "No se pudieron cargar rendiciones")
      }
    } finally {
      if (!opts?.silent) setLoading(false)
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
    setBusyId(id)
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
      setBusyId(null)
    }
  }

  const rejectOne = async () => {
    if (!rejectTarget) return
    setBusyId(rejectTarget.id)
    try {
      const res = await authFetch(`/api/payments/cash-settlements/${rejectTarget.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: rejectReason.trim() || null }),
      })
      if (!res.ok) {
        const body = await res.text()
        throw new Error(body || `Error ${res.status}`)
      }
      onAction?.("Rendición rechazada")
      setRejectTarget(null)
      setRejectReason("")
      await load()
    } catch (e) {
      onAction?.(e instanceof Error ? e.message : "No se pudo rechazar")
    } finally {
      setBusyId(null)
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
      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && items.length === 0 && (
        <p className="text-sm text-muted-foreground">No hay rendiciones pendientes.</p>
      )}
      {!loading && items.length > 0 && (
        <ul className="space-y-3">
          {items.map((item) => (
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
                      disabled={busyId === item.id}
                      onClick={() => void confirmOne(item.id)}
                    >
                      Confirmar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === item.id}
                      onClick={() => {
                        setRejectTarget(item)
                        setRejectReason("")
                      }}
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

      <Dialog open={rejectTarget != null} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rechazar rendición</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder="Motivo (opcional)"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancelar
            </Button>
            <Button disabled={busyId != null} onClick={() => void rejectOne()}>
              Rechazar rendición
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
