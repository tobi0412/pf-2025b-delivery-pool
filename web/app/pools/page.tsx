"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isRiderAccount } from "@/lib/auth-roles"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import {
  ArrowLeft,
  Building2,
  Copy,
  Link2,
  LogOut,
  Plus,
  Store,
  UserCircle2,
  UsersRound,
  Clock,
} from "lucide-react"
import PoolLiquidationsSection from "@/components/PoolLiquidationsSection"
import PoolIncidentsSection from "@/components/PoolIncidentsSection"
import PoolHonorarioConfigSection from "@/components/PoolHonorarioConfigSection"
import PoolPayoutSection from "@/components/PoolPayoutSection"
import PoolComplianceSection from "@/components/PoolComplianceSection"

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

type ShiftBookingRow = {
  id: number
  rider_id: number
  rider_name: string
  pool_id: number
  slot_id: number
  service_date: string
  start_time: string
  end_time: string
  slot_label: string | null
  status: string
  late_cancel: boolean
  checked_in_at?: string | null
  checked_out_at?: string | null
}

type ShiftSlotRow = {
  id: number
  pool_id: number
  day_of_week: string | null
  local_date: string | null
  start_time: string
  end_time: string
  label: string | null
  max_motorcycles: number
  active: boolean
}

const DAY_OPTIONS = [
  { value: "MONDAY", label: "Lunes" },
  { value: "TUESDAY", label: "Martes" },
  { value: "WEDNESDAY", label: "Miércoles" },
  { value: "THURSDAY", label: "Jueves" },
  { value: "FRIDAY", label: "Viernes" },
  { value: "SATURDAY", label: "Sábado" },
  { value: "SUNDAY", label: "Domingo" },
] as const

function dayLabel(day: string | null): string {
  if (!day) return "—"
  return DAY_OPTIONS.find((d) => d.value === day)?.label ?? day
}

function formatTime(t: string): string {
  return t?.length >= 5 ? t.slice(0, 5) : t
}

type PoolRosterApi = {
  pool: {
    id: number
    name: string
    admin_business_id: number | null
    operation_radius_meters: number | null
    cash_limit_default: number | null
    active: boolean | null
  }
  businesses: { id: number; name: string; is_admin: boolean }[]
  riders: { id: number; name: string }[]
}

function formatKm(meters: number | null | undefined): string {
  if (meters == null) return "—"
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`
  return `${meters} m`
}

export default function PoolsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [businesses, setBusinesses] = useState<BusinessRow[]>([])
  const [rosters, setRosters] = useState<Record<number, PoolRosterApi>>({})
  const [shiftSlots, setShiftSlots] = useState<Record<number, ShiftSlotRow[]>>({})
  const [shiftBookings, setShiftBookings] = useState<Record<number, ShiftBookingRow[]>>({})
  const [busy, setBusy] = useState(false)

  const [slotFormByPool, setSlotFormByPool] = useState<
    Record<
      number,
      {
        day: string
        start: string
        end: string
        label: string
        max: string
      }
    >
  >({})

  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState("")
  const [createRadius, setCreateRadius] = useState("50000")
  const [createAdminBizId, setCreateAdminBizId] = useState<number | "">("")

  const [inviteByPool, setInviteByPool] = useState<
    Record<number, { token: string; expires_at: string; invitee_type: string } | null>
  >({})
  const [riderInviteByPool, setRiderInviteByPool] = useState<
    Record<number, { token: string; expires_at: string } | null>
  >({})
  const [leaveBizChoiceByPool, setLeaveBizChoiceByPool] = useState<Record<number, number | "">>({})

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  const businessesSansPool = useMemo(() => businesses.filter((b) => !b.pool_id), [businesses])

  const poolIds = useMemo(() => {
    const s = new Set<number>()
    for (const b of businesses) {
      if (b.pool_id) s.add(b.pool_id)
    }
    return [...s].sort((a, b) => a - b)
  }, [businesses])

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

    const rosterMap: Record<number, PoolRosterApi> = {}
    const slotsMap: Record<number, ShiftSlotRow[]> = {}
    const bookingsMap: Record<number, ShiftBookingRow[]> = {}
    const seen = new Set<number>()
    for (const b of list) {
      if (b.pool_id && !seen.has(b.pool_id)) {
        seen.add(b.pool_id)
        const rr = await authFetch(`/api/pools/${b.pool_id}/roster`)
        if (rr.ok) rosterMap[b.pool_id] = await rr.json()
        const sr = await authFetch(`/api/pools/${b.pool_id}/shift-slots`)
        if (sr.ok) slotsMap[b.pool_id] = await sr.json()
        const br = await authFetch(`/api/pools/${b.pool_id}/shift-bookings`)
        if (br.ok) bookingsMap[b.pool_id] = await br.json()
      }
    }
    setRosters(rosterMap)
    setShiftSlots(slotsMap)
    setShiftBookings(bookingsMap)
    setLoading(false)
  }, [authFetch, router])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!createOpen) return
    if (businessesSansPool.length === 1) {
      setCreateAdminBizId(businessesSansPool[0].id)
    } else {
      setCreateAdminBizId("")
    }
  }, [createOpen, businessesSansPool])

  const handleCreatePool = async () => {
    const adminId =
      businessesSansPool.length === 1
        ? businessesSansPool[0].id
        : typeof createAdminBizId === "number"
          ? createAdminBizId
          : null
    if (adminId == null) {
      setError("Elegí qué comercio será administrador del pool.")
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
          admin_business_id: adminId,
          operation_radius_meters: radius,
          active: true,
        }),
      })
      if (!res.ok) {
        setError((await res.text()) || `Error ${res.status}`)
        return
      }
      setCreateOpen(false)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleGenerateInvite = async (poolId: number) => {
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}/invitations`, { method: "POST" })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      const data: { token: string; pool_id: number; expires_at: string; invitee_type: string } =
        await res.json()
      setInviteByPool((prev) => ({
        ...prev,
        [poolId]: {
          token: data.token,
          expires_at: data.expires_at,
          invitee_type: data.invitee_type ?? "BUSINESS",
        },
      }))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleRemoveFromPool = async (poolId: number, kind: "rider" | "business", memberId: number) => {
    if (!confirm(`¿Quitar ${kind === "rider" ? "repartidor" : "comercio"} del pool?`)) return
    setBusy(true)
    setError(null)
    try {
      const path =
        kind === "rider"
          ? `/api/pools/${poolId}/riders/${memberId}`
          : `/api/pools/${poolId}/businesses/${memberId}`
      const res = await authFetch(path, { method: "DELETE" })
      if (!res.ok) {
        setError((await res.text()) || `Error ${res.status}`)
        return
      }
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleGenerateRiderInvite = async (poolId: number) => {
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}/invitations?invitee_type=RIDER`, {
        method: "POST",
      })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      const data: { token: string; expires_at: string } = await res.json()
      setRiderInviteByPool((prev) => ({
        ...prev,
        [poolId]: { token: data.token, expires_at: data.expires_at },
      }))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const copyInviteLink = (token: string) => {
    const url = `${typeof window !== "undefined" ? window.location.origin : ""}/pools/join?token=${token}`
    void navigator.clipboard.writeText(url)
  }

  const copyRiderInviteLink = (poolId: number, token: string) => {
    const url = `deliverypool://join-pool?poolId=${poolId}&token=${encodeURIComponent(token)}`
    void navigator.clipboard.writeText(url)
  }

  const myBusinessIdsInPool = (poolId: number) =>
    businesses.filter((b) => b.pool_id === poolId).map((b) => b.id)

  const resolveLeaveBusinessId = (poolId: number): number | null => {
    const mine = myBusinessIdsInPool(poolId)
    if (mine.length === 0) return null
    if (mine.length === 1) return mine[0]
    const choice = leaveBizChoiceByPool[poolId]
    if (typeof choice === "number" && mine.includes(choice)) return choice
    return null
  }

  const defaultSlotForm = () => ({
    day: "MONDAY",
    start: "12:00",
    end: "14:00",
    label: "",
    max: "2",
  })

  const slotFormFor = (poolId: number) => slotFormByPool[poolId] ?? defaultSlotForm()

  const loadShiftSlots = async (poolId: number) => {
    const sr = await authFetch(`/api/pools/${poolId}/shift-slots`)
    if (sr.ok) {
      const rows: ShiftSlotRow[] = await sr.json()
      setShiftSlots((prev) => ({ ...prev, [poolId]: rows }))
    }
  }

  const handleCreateShiftSlot = async (poolId: number) => {
    const form = slotFormFor(poolId)
    if (!form.start || !form.end) {
      setError("Horario de inicio y fin obligatorios.")
      return
    }
    const max = Number(form.max)
    if (!Number.isFinite(max) || max < 1) {
      setError("Cupo de motos debe ser al menos 1.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch(`/api/pools/${poolId}/shift-slots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day_of_week: form.day,
          start_time: form.start.length === 5 ? `${form.start}:00` : form.start,
          end_time: form.end.length === 5 ? `${form.end}:00` : form.end,
          label: form.label.trim() || null,
          max_motorcycles: max,
          active: true,
        }),
      })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      await loadShiftSlots(poolId)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleToggleSlotActive = async (slot: ShiftSlotRow) => {
    setBusy(true)
    setError(null)
    try {
      const res = await authFetch(`/api/shift-slots/${slot.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !slot.active }),
      })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      await loadShiftSlots(slot.pool_id)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  const handleLeavePool = async (poolId: number) => {
    const bizId = resolveLeaveBusinessId(poolId)
    if (bizId == null) {
      setError("Elegí qué comercio sale del pool (tenés más de uno en este pool).")
      return
    }
    const roster = rosters[poolId]
    const amAdmin = roster?.pool.admin_business_id === bizId
    const soloAdminPuedeCerrar =
      amAdmin && roster && roster.businesses.length === 1 && roster.riders.length === 0

    const msg = soloAdminPuedeCerrar
      ? "Vas a cerrar el pool y sacar tu comercio (estás solo, sin otros comercios ni repartidores). ¿Continuar?"
      : "¿Sacar tu comercio de este pool?"
    if (!confirm(msg)) return

    setBusy(true)
    setError(null)
    try {
      const res = await authFetch("/api/businesses/me/leave-pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business_id: bizId }),
      })
      if (!res.ok) {
        setError(await res.text())
        return
      }
      setInviteByPool((prev) => {
        const next = { ...prev }
        delete next[poolId]
        return next
      })
      setLeaveBizChoiceByPool((prev) => {
        const next = { ...prev }
        delete next[poolId]
        return next
      })
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30">
        <p className="text-muted-foreground text-sm">Cargando cooperativa…</p>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-muted/40">
      <div className="mx-auto max-w-3xl px-4 py-8 pb-16 space-y-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <Button variant="ghost" size="sm" className="-ml-2 gap-2 text-muted-foreground w-fit" asChild>
              <Link href="/">
                <ArrowLeft className="h-4 w-4" />
                Volver al panel
              </Link>
            </Button>
            <div className="flex items-center gap-3 pt-1">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <UsersRound className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">Cooperativa de reparto</h1>
                <p className="text-sm text-muted-foreground max-w-md">
                  Compartí pool con otros comercios solo por invitación. Un comercio = un pool a la vez.
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button variant="outline" size="sm" asChild>
              <Link href="/pools/join">Unirme con invitación</Link>
            </Button>
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <Button
                size="sm"
                className="gap-2 shadow-sm"
                type="button"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="h-4 w-4" />
                Nuevo pool
              </Button>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Crear pool</DialogTitle>
                  <DialogDescription>
                    Tu comercio administrador queda en el pool. Podés invitar al resto después.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-2">
                  {businessesSansPool.length === 0 ? (
                    <p className="text-sm text-destructive">Todos tus comercios ya están en un pool.</p>
                  ) : businessesSansPool.length > 1 ? (
                    <div className="space-y-2">
                      <Label>Administrador del pool</Label>
                      <select
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        value={createAdminBizId === "" ? "" : String(createAdminBizId)}
                        onChange={(e) =>
                          setCreateAdminBizId(e.target.value ? Number(e.target.value) : "")
                        }
                      >
                        <option value="">Elegí comercio…</option>
                        {businessesSansPool.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                  <div className="space-y-2">
                    <Label htmlFor="pname">Nombre del pool</Label>
                    <Input
                      id="pname"
                      value={createName}
                      onChange={(e) => setCreateName(e.target.value)}
                      placeholder="Ej. Pool Centro"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rad">Radio operativo</Label>
                    <Input
                      id="rad"
                      type="number"
                      min={100}
                      value={createRadius}
                      onChange={(e) => setCreateRadius(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">En metros (ej. 50000 = 50 km).</p>
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    disabled={
                      busy ||
                      businessesSansPool.length === 0 ||
                      (businessesSansPool.length > 1 && createAdminBizId === "")
                    }
                    onClick={() => void handleCreatePool()}
                  >
                    Crear
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {businesses.length === 0 ? (
          <div className="rounded-xl border bg-card p-8 text-center text-muted-foreground text-sm">
            No tenés comercios cargados. Creá uno desde el panel principal.
          </div>
        ) : poolIds.length === 0 ? (
          <div className="rounded-xl border bg-card p-10 text-center space-y-3 shadow-sm">
            <Building2 className="h-10 w-10 mx-auto text-muted-foreground/70" />
            <p className="font-medium text-foreground">Aún no estás en ningún pool</p>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              Creá un pool cooperativo o pedí un enlace de invitación a otro comercio.
            </p>
            <Button
              className="mt-2"
              type="button"
              onClick={() => setCreateOpen(true)}
              disabled={businessesSansPool.length === 0}
            >
              Crear mi primer pool
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {poolIds.map((pid) => {
              const roster = rosters[pid]
              const mine = businesses.filter((b) => b.pool_id === pid)
              const isAdminHere =
                roster?.pool.admin_business_id != null &&
                mine.some((b) => b.id === roster.pool.admin_business_id)

              const invite = inviteByPool[pid]
              const riderInvite = riderInviteByPool[pid]
              const bizCount = roster?.businesses.length ?? 0
              const riderCount = roster?.riders.length ?? 0

              const myIds = mine.map((b) => b.id)
              const leaveNeedsPick = myIds.length > 1
              const leavePick = leaveBizChoiceByPool[pid]

              const effectiveLeaveBizId: number | null =
                mine.length === 1
                  ? mine[0].id
                  : typeof leavePick === "number" && myIds.includes(leavePick)
                    ? leavePick
                    : null

              const adminBizId = roster?.pool.admin_business_id
              const soloParaAdminSalir =
                adminBizId != null &&
                bizCount === 1 &&
                riderCount === 0 &&
                myIds.includes(adminBizId)

              const puedeSalir =
                roster &&
                mine.some((b) => {
                  if (b.id === roster.pool.admin_business_id) {
                    return soloParaAdminSalir
                  }
                  return true
                })

              const leaveIsClosingPool =
                roster &&
                effectiveLeaveBizId != null &&
                roster.pool.admin_business_id === effectiveLeaveBizId &&
                bizCount === 1 &&
                riderCount === 0

              return (
                <section
                  key={pid}
                  className="overflow-hidden rounded-2xl border bg-card shadow-sm"
                >
                  <div className="border-b bg-muted/30 px-5 py-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-semibold truncate">
                          {roster?.pool.name ?? `Pool #${pid}`}
                        </h2>
                        {roster?.pool.active === false && (
                          <Badge variant="secondary">Inactivo</Badge>
                        )}
                        {isAdminHere ? (
                          <Badge className="font-normal">Administrás este pool</Badge>
                        ) : mine.length > 0 ? (
                          <Badge variant="outline" className="font-normal">
                            Mi comercio en el pool
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
                        <span>Radio: {formatKm(roster?.pool.operation_radius_meters)}</span>
                        <span>
                          Comercios: {bizCount} · Repartidores: {riderCount}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {isAdminHere && (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="gap-2"
                            disabled={busy}
                            onClick={() => void handleGenerateInvite(pid)}
                          >
                            <Link2 className="h-4 w-4" />
                            Invitar comercio
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-2"
                            disabled={busy}
                            onClick={() => void handleGenerateRiderInvite(pid)}
                          >
                            <UserCircle2 className="h-4 w-4" />
                            Invitar repartidor
                          </Button>
                        </>
                      )}
                      {puedeSalir && (
                        <>
                          {leaveNeedsPick && (
                            <select
                              className="h-9 rounded-md border border-input bg-background px-2 text-sm max-w-[180px]"
                              value={leavePick === undefined || leavePick === "" ? "" : String(leavePick)}
                              onChange={(e) =>
                                setLeaveBizChoiceByPool((prev) => ({
                                  ...prev,
                                  [pid]: e.target.value ? Number(e.target.value) : "",
                                }))
                              }
                            >
                              <option value="">Comercio a sacar…</option>
                              {mine.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name}
                                </option>
                              ))}
                            </select>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-2 text-destructive border-destructive/30 hover:bg-destructive/5"
                            disabled={
                              busy || (leaveNeedsPick && (leavePick === "" || leavePick === undefined))
                            }
                            onClick={() => void handleLeavePool(pid)}
                          >
                            <LogOut className="h-4 w-4" />
                            {leaveIsClosingPool ? "Cerrar pool y salir" : "Salir del pool"}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-0 md:divide-x divide-border">
                    <div className="p-5 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <Store className="h-4 w-4 text-muted-foreground" />
                        Comercios en el pool
                      </div>
                      <Separator />
                      {!roster || roster.businesses.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Nadie cargado todavía.</p>
                      ) : (
                        <ul className="space-y-2">
                          {roster.businesses.map((mb) => (
                            <li
                              key={mb.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm"
                            >
                              <span className="truncate font-medium">{mb.name || `Comercio #${mb.id}`}</span>
                              <span className="shrink-0 flex gap-1 items-center">
                                {mb.is_admin && (
                                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-normal">
                                    Admin
                                  </Badge>
                                )}
                                {myIds.includes(mb.id) && (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                                    Vos
                                  </Badge>
                                )}
                                {isAdminHere && !mb.is_admin && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-destructive"
                                    disabled={busy}
                                    onClick={() => void handleRemoveFromPool(pid, "business", mb.id)}
                                  >
                                    Quitar
                                  </Button>
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="p-5 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <UserCircle2 className="h-4 w-4 text-muted-foreground" />
                        Repartidores en el pool
                      </div>
                      <Separator />
                      {!roster || roster.riders.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Sin repartidores en este pool.</p>
                      ) : (
                        <ul className="space-y-2">
                          {roster.riders.map((r) => (
                            <li
                              key={r.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm"
                            >
                              <span className="font-medium truncate">{r.name}</span>
                              {isAdminHere && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-destructive shrink-0"
                                  disabled={busy}
                                  onClick={() => void handleRemoveFromPool(pid, "rider", r.id)}
                                >
                                  Quitar
                                </Button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="border-t px-5 py-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <Clock className="h-4 w-4 text-muted-foreground" />
                      Franjas de turno
                    </div>
                    <Separator />
                    {(shiftSlots[pid] ?? []).length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        Sin franjas cargadas{isAdminHere ? " — creá la primera abajo." : "."}
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {(shiftSlots[pid] ?? []).map((slot) => (
                          <li
                            key={slot.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm"
                          >
                            <span>
                              {slot.local_date
                                ? new Date(slot.local_date + "T12:00:00").toLocaleDateString("es-AR")
                                : dayLabel(slot.day_of_week)}{" "}
                              {formatTime(slot.start_time)}–{formatTime(slot.end_time)}
                              {slot.label ? (
                                <span className="text-muted-foreground"> · {slot.label}</span>
                              ) : null}
                              <span className="text-muted-foreground"> · cupo {slot.max_motorcycles}</span>
                            </span>
                            <span className="flex items-center gap-2 shrink-0">
                              {!slot.active && (
                                <Badge variant="secondary" className="text-[10px] font-normal">
                                  Inactivo
                                </Badge>
                              )}
                              {isAdminHere && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={busy}
                                  onClick={() => void handleToggleSlotActive(slot)}
                                >
                                  {slot.active ? "Desactivar" : "Activar"}
                                </Button>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {isAdminHere && (
                      <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          Nueva franja (plantilla semanal)
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label className="text-xs">Día</Label>
                            <select
                              className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                              value={slotFormFor(pid).day}
                              onChange={(e) =>
                                setSlotFormByPool((prev) => ({
                                  ...prev,
                                  [pid]: { ...slotFormFor(pid), day: e.target.value },
                                }))
                              }
                            >
                              {DAY_OPTIONS.map((d) => (
                                <option key={d.value} value={d.value}>
                                  {d.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Etiqueta (opcional)</Label>
                            <Input
                              value={slotFormFor(pid).label}
                              onChange={(e) =>
                                setSlotFormByPool((prev) => ({
                                  ...prev,
                                  [pid]: { ...slotFormFor(pid), label: e.target.value },
                                }))
                              }
                              placeholder="Ej. Almuerzo"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Desde</Label>
                            <Input
                              type="time"
                              value={slotFormFor(pid).start}
                              onChange={(e) =>
                                setSlotFormByPool((prev) => ({
                                  ...prev,
                                  [pid]: { ...slotFormFor(pid), start: e.target.value },
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Hasta</Label>
                            <Input
                              type="time"
                              value={slotFormFor(pid).end}
                              onChange={(e) =>
                                setSlotFormByPool((prev) => ({
                                  ...prev,
                                  [pid]: { ...slotFormFor(pid), end: e.target.value },
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Cupo motos</Label>
                            <Input
                              type="number"
                              min={1}
                              value={slotFormFor(pid).max}
                              onChange={(e) =>
                                setSlotFormByPool((prev) => ({
                                  ...prev,
                                  [pid]: { ...slotFormFor(pid), max: e.target.value },
                                }))
                              }
                            />
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleCreateShiftSlot(pid)}
                        >
                          Agregar franja
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="border-t px-5 py-4 space-y-3">
                    <p className="text-sm font-medium text-foreground">Reservas de turnos</p>
                    <Separator />
                    {(shiftBookings[pid] ?? []).length === 0 ? (
                      <p className="text-sm text-muted-foreground">Sin reservas registradas.</p>
                    ) : (
                      <ul className="space-y-2 max-h-48 overflow-y-auto">
                        {(shiftBookings[pid] ?? []).map((b) => (
                          <li
                            key={b.id}
                            className="rounded-lg bg-muted/50 px-3 py-2 text-sm flex flex-wrap justify-between gap-2"
                          >
                            <span>
                              <span className="font-medium">{b.rider_name}</span>
                              {" · "}
                              {new Date(b.service_date + "T12:00:00").toLocaleDateString("es-AR")}{" "}
                              {formatTime(b.start_time)}–{formatTime(b.end_time)}
                            </span>
                            <Badge variant={b.status === "BOOKED" ? "default" : "secondary"}>
                              {b.status}
                              {b.late_cancel ? " (tarde)" : ""}
                              {b.checked_in_at ? " · check-in ✓" : ""}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {invite && (
                    <div className="border-t bg-muted/20 px-5 py-4 space-y-3">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Invitación comercio
                      </p>
                      <div className="rounded-lg border bg-background p-3 space-y-2 text-sm">
                        <code className="block text-xs break-all text-muted-foreground">{invite.token}</code>
                        <p className="text-xs text-muted-foreground">
                          Vence: {new Date(invite.expires_at).toLocaleString("es-AR")}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => copyInviteLink(invite.token)}
                        >
                          <Copy className="h-4 w-4" />
                          Copiar enlace para invitar
                        </Button>
                      </div>
                    </div>
                  )}

                  {riderInvite && (
                    <div className="border-t bg-muted/20 px-5 py-4 space-y-3">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Invitación repartidor (app móvil)
                      </p>
                      <div className="rounded-lg border bg-background p-3 space-y-2 text-sm">
                        <code className="block text-xs break-all text-muted-foreground">
                          {riderInvite.token}
                        </code>
                        <p className="text-xs text-muted-foreground">
                          Vence: {new Date(riderInvite.expires_at).toLocaleString("es-AR")}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => copyRiderInviteLink(pid, riderInvite.token)}
                        >
                          <Copy className="h-4 w-4" />
                          Copiar deep link móvil
                        </Button>
                      </div>
                    </div>
                  )}

                  {isAdminHere && (
                    <PoolHonorarioConfigSection poolId={pid} isAdmin={!!isAdminHere} authFetch={authFetch} />
                  )}

                  {(isAdminHere || mine.length > 0) && (
                    <div className="border-t px-5 py-4">
                      <PoolPayoutSection
                        poolId={pid}
                        isAdmin={!!isAdminHere}
                        isBusinessMember={mine.length > 0}
                        authFetch={authFetch}
                      />
                    </div>
                  )}

                  <PoolLiquidationsSection
                    poolId={pid}
                    isAdmin={!!isAdminHere}
                    myBusinessIds={myIds}
                    authFetch={authFetch}
                  />

                  {isAdminHere && (
                    <PoolIncidentsSection poolId={pid} authFetch={authFetch} />
                  )}

                  {isAdminHere && (
                    <PoolComplianceSection poolId={pid} authFetch={authFetch} />
                  )}
                </section>
              )
            })}
          </div>
        )}

        {businessesSansPool.length > 0 && poolIds.length > 0 && (
          <p className="text-center text-xs text-muted-foreground">
            Tenés {businessesSansPool.length} comercio{businessesSansPool.length > 1 ? "s" : ""} sin pool — podés
            crear otro pool con el botón &quot;Nuevo pool&quot;.
          </p>
        )}
      </div>
    </main>
  )
}
