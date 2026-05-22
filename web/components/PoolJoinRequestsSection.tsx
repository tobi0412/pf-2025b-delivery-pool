"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  listPoolJoinRequests,
  resolveJoinRequest,
  type PoolJoinRequest,
} from "@/lib/pool-discovery-api"

type Props = {
  poolId: number
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onChanged?: () => void
}

function statusVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "PENDING") return "default"
  if (status === "ACCEPTED") return "secondary"
  if (status === "APPROVED") return "outline"
  return "destructive"
}

export default function PoolJoinRequestsSection({ poolId, authFetch, onChanged }: Props) {
  const [loading, setLoading] = useState(true)
  const [requests, setRequests] = useState<PoolJoinRequest[]>([])
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await listPoolJoinRequests(authFetch, poolId)
      setRequests(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar las solicitudes")
      setRequests([])
    } finally {
      setLoading(false)
    }
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const resolve = async (req: PoolJoinRequest, status: "APPROVED" | "REJECTED") => {
    setBusyId(req.id)
    setError(null)
    try {
      await resolveJoinRequest(authFetch, poolId, req.id, {
        status,
        rejection_reason: status === "REJECTED" ? "ADMIN" : undefined,
      })
      await load()
      onChanged?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo resolver la solicitud")
    } finally {
      setBusyId(null)
    }
  }

  const pending = requests.filter((r) => r.status === "PENDING" || r.status === "ACCEPTED")
  const recent = requests.filter((r) => r.status !== "PENDING" && r.status !== "ACCEPTED").slice(0, 20)

  if (loading) {
    return <p className="text-sm text-muted-foreground">Cargando solicitudes…</p>
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div>
        <h3 className="text-sm font-bold">Pendientes</h3>
        {pending.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No hay solicitudes pendientes.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {pending.map((req) => (
              <li
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-muted/60 p-3 text-sm"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold">
                    {req.requester_name ?? `${req.requester_type} #${req.requester_id}`}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {req.requester_type} · {new Date(req.created_at).toLocaleString("es-AR")}
                  </p>
                  {req.message && <p className="text-xs italic text-muted-foreground">{req.message}</p>}
                  <Badge variant={statusVariant(req.status)}>{req.status}</Badge>
                </div>
                {req.status === "PENDING" && (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      disabled={busyId === req.id}
                      onClick={() => void resolve(req, "APPROVED")}
                    >
                      Aprobar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === req.id}
                      onClick={() => void resolve(req, "REJECTED")}
                    >
                      Rechazar
                    </Button>
                  </div>
                )}
                {req.status === "ACCEPTED" && (
                  <p className="text-xs text-muted-foreground">Esperando que el rider elija turnos</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {recent.length > 0 && (
        <div>
          <h3 className="text-sm font-bold">Recientes</h3>
          <ul className="mt-2 space-y-2">
            {recent.map((req) => (
              <li
                key={req.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-muted/40 p-2 text-xs text-muted-foreground"
              >
                <span>{req.requester_name ?? req.requester_type}</span>
                <Badge variant={statusVariant(req.status)}>{req.status}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
