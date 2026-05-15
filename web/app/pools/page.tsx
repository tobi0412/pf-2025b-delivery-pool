"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isRiderAccount } from "@/lib/auth-roles"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Users, ArrowLeft, Copy, PlusCircle, LogOut, Link2 } from "lucide-react"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

type BusinessRow = {
  id: number
  name: string
  address: string
  pool_id: number | null
}

type PoolRow = {
  id: number
  name: string
  admin_business_id: number | null
  operation_radius_meters: number | null
  cash_limit_default: number | null
}

export default function PoolsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [businesses, setBusinesses] = useState<BusinessRow[]>([])
  const [poolCache, setPoolCache] = useState<Record<number, PoolRow>>({})
  const [selectedBiz, setSelectedBiz] = useState<number | "">("")

  const [createName, setCreateName] = useState("")
  const [createRadius, setCreateRadius] = useState("50000")
  const [busy, setBusy] = useState(false)

  const [inviteToken, setInviteToken] = useState<string | null>(null)
  const [inviteExpires, setInviteExpires] = useState<string | null>(null)

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  const load = useCallback(async () => {
    setError(null)
    const sb = getSupabaseBrowserClient()
    const { data } = await sb!.auth.getSession()
    if (!data.session) {
      router.replace("/login")
      return
    }
    if (isRiderAccount(data.session.user)) {
      router.replace("/")
      return
    }
    const res = await authFetch("/api/businesses")
    if (!res.ok) {
      setError(await res.text())
      setLoading(false)
      return
    }
    const list: BusinessRow[] = await res.json()
    setBusinesses(list)
    const pools: Record<number, PoolRow> = {}
    for (const b of list) {
      if (b.pool_id) {
        const pr = await authFetch(`/api/pools/${b.pool_id}`)
        if (pr.ok) {
          pools[b.pool_id] = await pr.json()
        }
      }
    }
    setPoolCache(pools)
    if (list.length === 1) setSelectedBiz(list[0].id)
    setLoading(false)
  }, [authFetch, router])

  useEffect(() => {
    void load()
  }, [load])

  const selectedBusiness = useMemo(
    () => businesses.find((b) => b.id === selectedBiz) ?? null,
    [businesses, selectedBiz]
  )

  const poolForSelected = selectedBusiness?.pool_id ? poolCache[selectedBusiness.pool_id] ?? null : null

  const isAdminOfCurrentPool =
    poolForSelected && selectedBusiness && poolForSelected.admin_business_id === selectedBusiness.id

  const handleCreatePool = async () => {
    if (!selectedBusiness) {
      setError("Elegí un comercio que será administrador del nuevo pool.")
      return
    }
    if (!createName.trim()) {
      setError("Nombre del pool obligatorio.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const radius = Number(createRadius) || 50000
      const res = await authFetch("/api/pools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: createName.trim(),
          admin_business_id: selectedBusiness.id,
          operation_radius_meters: radius,
          active: true,
        }),
      })
      if (!res.ok) {
        setError((await res.text()) || `Error ${res.status}`)
        return
      }
      setCreateName("")
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleGenerateInvite = async () => {
    if (!selectedBusiness?.pool_id || !isAdminOfCurrentPool) {
      setError("Solo el comercio administrador del pool puede generar invitaciones.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch(`/api/pools/${selectedBusiness.pool_id}/invitations`, { method: "POST" })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      const data: { token: string; pool_id: number; expires_at: string } = await res.json()
      setInviteToken(data.token)
      setInviteExpires(data.expires_at)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleLeavePool = async () => {
    if (!selectedBusiness?.pool_id) return
    if (!confirm("¿Salir de este pool? Si sos el administrador, no podés salir desde acá.")) return
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch("/api/businesses/me/leave-pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business_id: selectedBusiness.id }),
      })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      setInviteToken(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const copyInviteLink = () => {
    if (!inviteToken) return
    const url = `${typeof window !== "undefined" ? window.location.origin : ""}/pools/join?token=${inviteToken}`
    void navigator.clipboard.writeText(url)
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Cargando…</p>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" asChild className="gap-2">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Panel
            </Link>
          </Button>
          <div className="flex items-center gap-2 text-primary">
            <Users className="h-6 w-6" />
            <h1 className="text-2xl font-bold">Pools cooperativos</h1>
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          Un comercio solo puede estar en <strong>un</strong> pool. Para sumar otro comercio, el administrador del pool
          genera una <strong>invitación</strong> y comparte el enlace; el otro comercio acepta desde “Unirse con
          invitación”.
        </p>

        {error && (
          <div className="p-3 text-sm text-destructive border border-destructive/30 rounded-lg bg-destructive/5">
            {error}
          </div>
        )}

        <Card className="p-6 space-y-4 border-2 border-primary/15">
          <h2 className="font-semibold text-lg">Tus comercios</h2>
          {businesses.length === 0 ? (
            <p className="text-muted-foreground text-sm">No hay comercios. Creá uno desde el panel principal.</p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="biz">Comercio activo</Label>
              <select
                id="biz"
                className="w-full border rounded-md px-3 py-2 bg-background"
                value={selectedBiz === "" ? "" : String(selectedBiz)}
                onChange={(e) => setSelectedBiz(e.target.value ? Number(e.target.value) : "")}
              >
                <option value="">Seleccionar…</option>
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.pool_id ? `(pool #${b.pool_id})` : "(sin pool)"}
                  </option>
                ))}
              </select>
              {selectedBusiness && (
                <p className="text-xs text-muted-foreground">
                  {selectedBusiness.pool_id
                    ? poolForSelected
                      ? `Pool "${poolForSelected.name}"${isAdminOfCurrentPool ? " — sos administrador" : ""}`
                      : "Cargando datos del pool…"
                    : "Este comercio no está en ningún pool."}
                </p>
              )}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4 border-2 border-secondary/20">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5" />
            <h2 className="font-semibold text-lg">Crear pool nuevo</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            El comercio elegido arriba queda como <strong>administrador</strong> del pool y se asocia automáticamente.
          </p>
          <div className="space-y-2">
            <Label htmlFor="pname">Nombre del pool</Label>
            <Input
              id="pname"
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              placeholder="Ej. Pool Caballito"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rad">Radio operativo (metros)</Label>
            <Input id="rad" type="number" min={100} value={createRadius} onChange={(e) => setCreateRadius(e.target.value)} />
          </div>
          <Button onClick={() => void handleCreatePool()} disabled={busy || !selectedBusiness}>
            Crear pool
          </Button>
        </Card>

        <Card className="p-6 space-y-4 border-2 border-muted">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5" />
            <h2 className="font-semibold text-lg">Invitación</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Solo el administrador del pool puede generar un token. Un uso por token; vence a los 7 días.
          </p>
          <Button variant="secondary" onClick={() => void handleGenerateInvite()} disabled={busy || !isAdminOfCurrentPool}>
            Generar invitación
          </Button>
          {inviteToken && (
            <div className="rounded-md border p-3 space-y-2 bg-muted/30 text-sm">
              <p>
                <span className="text-muted-foreground">Token:</span>{" "}
                <code className="break-all text-xs">{inviteToken}</code>
              </p>
              {inviteExpires && (
                <p className="text-xs text-muted-foreground">Vence: {new Date(inviteExpires).toLocaleString("es-AR")}</p>
              )}
              <Button type="button" variant="outline" size="sm" className="gap-2" onClick={copyInviteLink}>
                <Copy className="h-4 w-4" />
                Copiar enlace de invitación
              </Button>
              <p className="text-xs text-muted-foreground">
                Enlace:{" "}
                <Link className="text-primary underline" href={`/pools/join?token=${inviteToken}`}>
                  /pools/join?token=…
                </Link>
              </p>
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4 border-2 border-destructive/20">
          <div className="flex items-center gap-2">
            <LogOut className="h-5 w-5" />
            <h2 className="font-semibold text-lg">Salir del pool</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Si tu comercio es el administrador del pool, tenés que transferir el rol antes (endpoint administrativo) — acá
            solo podés salir si <strong>no</strong> sos administrador.
          </p>
          <Button variant="destructive" onClick={() => void handleLeavePool()} disabled={busy || !selectedBusiness?.pool_id || isAdminOfCurrentPool}>
            Salir del pool actual
          </Button>
        </Card>

        <Button variant="outline" asChild className="w-full">
          <Link href="/pools/join">Ir a unirse con invitación</Link>
        </Button>
      </div>
    </main>
  )
}
