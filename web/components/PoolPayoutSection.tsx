"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type PoolPayoutInfo = {
  pool_id: number
  admin_payout_cbu: string | null
  admin_payout_alias: string | null
  my_payout_cbu: string | null
  my_payout_alias: string | null
  rider_payouts: {
    rider_id: number
    rider_name: string
    payout_cbu: string | null
    payout_alias: string | null
  }[]
  business_payouts?: {
    business_id: number
    business_name: string
    payout_cbu: string | null
    payout_alias: string | null
  }[]
}

type Props = {
  poolId: number
  isAdmin: boolean
  isBusinessMember: boolean
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  /** member: vista del pool; admin-config: pantalla de administración del pool */
  mode?: "member" | "admin-config"
}

export default function PoolPayoutSection({
  poolId,
  isAdmin,
  isBusinessMember,
  authFetch,
  mode = "member",
}: Props) {
  const [info, setInfo] = useState<PoolPayoutInfo | null>(null)
  const [cbu, setCbu] = useState("")
  const [alias, setAlias] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await authFetch(`/api/pools/${poolId}/payout-info`)
    if (!res.ok) return
    const data: PoolPayoutInfo = await res.json()
    setInfo(data)
    setCbu(data.my_payout_cbu ?? "")
    setAlias(data.my_payout_alias ?? "")
  }, [authFetch, poolId])

  useEffect(() => {
    void load()
  }, [load])

  const saveMine = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch("/api/businesses/me/payout-details", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payout_cbu: cbu || null, payout_alias: alias || null }),
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(t || "No se pudo guardar")
      }
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar")
    } finally {
      setBusy(false)
    }
  }

  if (!info) return null

  const isAdminConfig = mode === "admin-config"
  const showAdminCbuReadonly = mode === "member" && isBusinessMember && !isAdmin && info.admin_payout_cbu
  const showOwnCbuForm =
    (mode === "member" && isBusinessMember && !isAdmin) || (isAdminConfig && isAdmin)

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-sm font-medium">
        {isAdminConfig ? "Tu CBU para cobrar honorarios" : "Pagos de honorarios (fuera del sistema)"}
      </p>
      <p className="text-xs text-muted-foreground">
        {isAdminConfig
          ? "Los repartidores te transfieren el neto de honorarios a esta cuenta."
          : "Los honorarios se pagan por transferencia. El admin publica su CBU; cada comercio publica el suyo."}
      </p>

      {showAdminCbuReadonly && (
        <div className="text-sm rounded-md bg-muted/50 px-3 py-2">
          <span className="font-medium">CBU del administrador del pool</span>
          <p className="font-mono text-xs mt-1">{info.admin_payout_cbu}</p>
          {info.admin_payout_alias && (
            <p className="text-muted-foreground text-xs">Alias: {info.admin_payout_alias}</p>
          )}
        </div>
      )}

      {showOwnCbuForm && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <Label htmlFor={`cbu-${poolId}`}>{isAdminConfig ? "CBU" : "Tu CBU"}</Label>
            <Input id={`cbu-${poolId}`} value={cbu} onChange={(e) => setCbu(e.target.value)} placeholder="22 dígitos" />
          </div>
          <div>
            <Label htmlFor={`alias-${poolId}`}>Alias (opcional)</Label>
            <Input id={`alias-${poolId}`} value={alias} onChange={(e) => setAlias(e.target.value)} />
          </div>
          <Button type="button" size="sm" disabled={busy} onClick={() => void saveMine()}>
            Guardar CBU
          </Button>
          {error && <p className="text-sm text-destructive col-span-full">{error}</p>}
        </div>
      )}

      {isAdminConfig && info.rider_payouts.length > 0 && (
        <div>
          <p className="text-sm font-medium mb-2">CBU de repartidores</p>
          <ul className="space-y-1 text-sm">
            {info.rider_payouts.map((r) => (
              <li key={r.rider_id} className="rounded-md bg-muted/40 px-2 py-1">
                <span className="font-medium">{r.rider_name}</span>
                <span className="text-muted-foreground">
                  {" "}
                  — {r.payout_cbu ?? "sin CBU"}
                  {r.payout_alias ? ` (${r.payout_alias})` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
