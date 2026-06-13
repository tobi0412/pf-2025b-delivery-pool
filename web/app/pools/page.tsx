"use client"

import { useCallback, useEffect, useMemo, useState, Suspense } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isAdminAccount, isRiderAccount } from "@/lib/auth-roles"
import { Button } from "@/components/ui/button"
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
import { Building2, Link2, Plus, AlertCircle, Users } from "lucide-react"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import { CommerceAlert, CommerceHero } from "@/components/commerce/commerce-ui"
import { PoolEmptyState, PoolSelector } from "@/components/pool/pool-ui"
import PoolWorkspace, {
  type PoolRosterApi,
  type ShiftReservationRow,
  type ShiftHistoryRow,
} from "@/components/PoolWorkspace"
import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "")

function webInviteOrigin() {
  if (configuredSiteUrl) return configuredSiteUrl
  return typeof window !== "undefined" ? window.location.origin : ""
}

type BusinessRow = {
  id: number
  name: string
  address: string
  pool_id: number | null
}

type PoolRow = {
  id: number
  name: string
}

function formatKm(meters: number | null | undefined): string {
  if (meters == null) return "—"
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`
  return `${meters} m`
}

function argentinaIsoDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${byType.year}-${byType.month}-${byType.day}`
}

export default function PoolsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-muted-foreground">
          Cargando pools…
        </div>
      }
    >
      <PoolsPageContent />
    </Suspense>
  )
}

function PoolsPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialTab = searchParams.get("tab") ?? undefined
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [businesses, setBusinesses] = useState<BusinessRow[]>([])
  const [adminPools, setAdminPools] = useState<PoolRow[]>([])
  const [rosters, setRosters] = useState<Record<number, PoolRosterApi>>({})
  const [shiftSlots, setShiftSlots] = useState<Record<number, ShiftSlotRow[]>>({})
  const [shiftBookings, setShiftBookings] = useState<Record<number, ShiftReservationRow[]>>({})
  const [shiftHistory, setShiftHistory] = useState<Record<number, ShiftHistoryRow[]>>({})
  const [busy, setBusy] = useState(false)
  const [selectedBusinessId, setSelectedBusinessId] = useState<number>(0)
  const [selectedPoolId, setSelectedPoolId] = useState<number | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState("")
  const [createRadius, setCreateRadius] = useState("50000")
  const [createCashLimit, setCreateCashLimit] = useState("500000")
  const [createCenterLat, setCreateCenterLat] = useState("-34.6037")
  const [createCenterLon, setCreateCenterLon] = useState("-58.3816")

  const [inviteByPool, setInviteByPool] = useState<
    Record<number, { token: string; expires_at: string; invitee_type: string } | null>
  >({})
  const [riderInviteByPool, setRiderInviteByPool] = useState<
    Record<number, { token: string; expires_at: string } | null>
  >({})
  const [leaveBizChoiceByPool, setLeaveBizChoiceByPool] = useState<Record<number, number | "">>({})
  const [removalTarget, setRemovalTarget] = useState<{
    poolId: number
    kind: "rider" | "business"
    memberId: number
  } | null>(null)
  const [removalReason, setRemovalReason] = useState<"OPERATIONAL" | "FRAUD">("OPERATIONAL")

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  const businessesSansPool = useMemo(() => businesses.filter((b) => !b.pool_id), [businesses])

  const poolIds = useMemo(() => {
    if (isAdmin) {
      return adminPools.map((p) => p.id).sort((a, b) => a - b)
    }
    const s = new Set<number>()
    for (const b of businesses) {
      if (b.pool_id) s.add(b.pool_id)
    }
    return [...s].sort((a, b) => a - b)
  }, [adminPools, businesses, isAdmin])

  useEffect(() => {
    if (poolIds.length === 0) {
      setSelectedPoolId(null)
    } else if (selectedPoolId == null || !poolIds.includes(selectedPoolId)) {
      setSelectedPoolId(poolIds[0])
    }
  }, [poolIds, selectedPoolId])

  const handleSignOut = async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
    router.replace("/login")
  }

  const load = useCallback(async () => {
    setError(null)
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      router.replace("/login")
      return
    }
    const session = await getSupabaseSession(sb)
    if (!session) {
      router.replace("/login")
      return
    }
    if (isRiderAccount(session.user)) {
      router.replace("/")
      return
    }
    const admin = isAdminAccount(session.user)
    setIsAdmin(admin)
    setUserEmail(session.user.email ?? null)

    if (admin) {
      setBusinesses([])
      setSelectedBusinessId(0)
      const poolsRes = await authFetch("/api/pools")
      if (!poolsRes.ok) {
        setError(await poolsRes.text())
        setLoading(false)
        return
      }
      const pools: PoolRow[] = await poolsRes.json()
      setAdminPools(pools)
      const rosterMap: Record<number, PoolRosterApi> = {}
      const slotsMap: Record<number, ShiftSlotRow[]> = {}
      const bookingsMap: Record<number, ShiftReservationRow[]> = {}
      const historyMap: Record<number, ShiftHistoryRow[]> = {}
      const historyFrom = new Date()
      historyFrom.setDate(historyFrom.getDate() - 30)
      const historyTo = new Date()
      historyTo.setDate(historyTo.getDate() + 30)
      const fromIso = argentinaIsoDate(historyFrom)
      const toIso = argentinaIsoDate(historyTo)
      for (const pool of pools) {
        const rr = await authFetch(`/api/pools/${pool.id}/roster`)
        if (rr.ok) rosterMap[pool.id] = await rr.json()
        const sr = await authFetch(`/api/pools/${pool.id}/shift-slots`)
        if (sr.ok) slotsMap[pool.id] = await sr.json()
        const br = await authFetch(`/api/pools/${pool.id}/shift-reservations`)
        if (br.ok) bookingsMap[pool.id] = await br.json()
        const hr = await authFetch(`/api/pools/${pool.id}/shift-history?from=${fromIso}&to=${toIso}`)
        if (hr.ok) historyMap[pool.id] = await hr.json()
      }
      setRosters(rosterMap)
      setShiftSlots(slotsMap)
      setShiftBookings(bookingsMap)
      setShiftHistory(historyMap)
      setLoading(false)
      return
    }

    setAdminPools([])
    const res = await authFetch("/api/businesses")
    if (!res.ok) {
      setError(await res.text())
      setLoading(false)
      return
    }
    const list: BusinessRow[] = await res.json()
    setBusinesses(list)
    if (list.length === 1) {
      setSelectedBusinessId(list[0].id)
    } else if (list.length > 1) {
      setSelectedBusinessId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0].id))
    }

    const rosterMap: Record<number, PoolRosterApi> = {}
    const slotsMap: Record<number, ShiftSlotRow[]> = {}
    const bookingsMap: Record<number, ShiftReservationRow[]> = {}
    const historyMap: Record<number, ShiftHistoryRow[]> = {}
    const seen = new Set<number>()
    const historyFrom = new Date()
    historyFrom.setDate(historyFrom.getDate() - 30)
    const historyTo = new Date()
    historyTo.setDate(historyTo.getDate() + 30)
    const fromIso = argentinaIsoDate(historyFrom)
    const toIso = argentinaIsoDate(historyTo)
    for (const b of list) {
      if (b.pool_id && !seen.has(b.pool_id)) {
        seen.add(b.pool_id)
        const rr = await authFetch(`/api/pools/${b.pool_id}/roster`)
        if (rr.ok) rosterMap[b.pool_id] = await rr.json()
        const sr = await authFetch(`/api/pools/${b.pool_id}/shift-slots`)
        if (sr.ok) slotsMap[b.pool_id] = await sr.json()
        const br = await authFetch(`/api/pools/${b.pool_id}/shift-reservations`)
        if (br.ok) bookingsMap[b.pool_id] = await br.json()
        const hr = await authFetch(
          `/api/pools/${b.pool_id}/shift-history?from=${fromIso}&to=${toIso}`
        )
        if (hr.ok) historyMap[b.pool_id] = await hr.json()
      }
    }
    setRosters(rosterMap)
    setShiftSlots(slotsMap)
    setShiftBookings(bookingsMap)
    setShiftHistory(historyMap)
    setLoading(false)
  }, [authFetch, router])

  useEffect(() => {
    void load()
  }, [load])

  const handleCreatePool = async () => {
    if (!isAdmin) {
      setError("Solo una cuenta administradora puede crear pools.")
      return
    }
    if (!createName.trim()) {
      setError("Nombre del pool obligatorio.")
      return
    }
    const centerLatitude = Number(createCenterLat)
    const centerLongitude = Number(createCenterLon)
    if (!Number.isFinite(centerLatitude) || !Number.isFinite(centerLongitude)) {
      setError("Centro operativo inválido.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const radius = Number(createRadius) || 50000
      const cashLimit = Number(createCashLimit) || 500000
      const res = await authFetch("/api/pools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: createName.trim(),
          center_latitude: centerLatitude,
          center_longitude: centerLongitude,
          operation_radius_meters: radius,
          cash_limit_default: cashLimit,
          active: true,
        }),
      })
      if (!res.ok) {
        setError((await res.text()) || `Error ${res.status}`)
        return
      }
      setCreateOpen(false)
      setCreateName("")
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

  const handleRemoveFromPool = async (
    poolId: number,
    kind: "rider" | "business",
    memberId: number,
    reason: "OPERATIONAL" | "FRAUD" = "OPERATIONAL"
  ) => {
    setBusy(true)
    setError(null)
    try {
      const path =
        kind === "rider"
          ? `/api/pools/${poolId}/riders/${memberId}`
          : `/api/pools/${poolId}/businesses/${memberId}`
      const res = await authFetch(path, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ removal_reason: reason }),
      })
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

  const confirmRemoval = async () => {
    if (!removalTarget) return
    await handleRemoveFromPool(
      removalTarget.poolId,
      removalTarget.kind,
      removalTarget.memberId,
      removalReason
    )
    setRemovalTarget(null)
    setRemovalReason("OPERATIONAL")
  }

  const copyInviteLink = (token: string) => {
    const url = `${webInviteOrigin()}/pools/join?token=${token}`
    void navigator.clipboard.writeText(url)
  }

  const copyRiderInviteLink = (poolId: number, token: string) => {
    const url = `${webInviteOrigin()}/rider/join?poolId=${poolId}&token=${encodeURIComponent(token)}`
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

  const handleLeavePool = async (poolId: number) => {
    const bizId = resolveLeaveBusinessId(poolId)
    if (bizId == null) {
      setError("Elegí qué comercio sale del pool (tenés más de uno en este pool).")
      return
    }
    if (!confirm("¿Sacar tu comercio de este pool?")) return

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
      setRiderInviteByPool((prev) => {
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
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background">
        <p className="text-sm text-muted-foreground">Cargando cooperativa…</p>
      </div>
    )
  }

  const activePoolId = selectedPoolId

  return (
    <CommercePageFrame
      email={userEmail}
      businesses={businesses}
      selectedBusinessId={selectedBusinessId}
      onBusinessChange={setSelectedBusinessId}
      onSignOut={handleSignOut}
      maxWidth="6xl"
      role={isAdmin ? "admin" : "business"}
    >
      <CommerceHero
        eyebrow={isAdmin ? "Administración" : "Cooperativa"}
        title={isAdmin ? "Administración de pools" : "Pool de reparto"}
        description={
          isAdmin
            ? "Gestioná pools, turnos, solicitudes, liquidaciones y compensaciones sin operar como comercio."
            : "Compartí repartidores y turnos con otros comercios por invitación. Cada comercio puede estar en un solo pool a la vez."
        }
        actions={
          <>
            {!isAdmin ? (
              <Button variant="outline" className="font-semibold shadow-md" asChild>
                <Link href="/pools/join">
                  <Link2 className="mr-2 h-4 w-4" />
                  Unirme
                </Link>
              </Button>
            ) : null}
            {!isAdmin && businessesSansPool.length > 0 ? (
              <Button variant="outline" className="font-medium" asChild>
                <Link href="/pools/explore">Explorar cercanos</Link>
              </Button>
            ) : null}
            {isAdmin ? (
              <Button
                className="gap-2 font-bold shadow-lg hover:shadow-xl"
                type="button"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="h-4 w-4" />
                Nuevo pool
              </Button>
            ) : null}
          </>
        }
      />

      {error ? (
        <CommerceAlert variant="error">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Error</p>
              <p>{error}</p>
            </div>
          </div>
        </CommerceAlert>
      ) : null}

      {isAdmin && poolIds.length === 0 ? (
          <PoolEmptyState
            icon={Users}
            title="Todavía no administrás pools"
            description="Creá un pool para empezar a invitar comercios y repartidores."
            action={
              <Button
                className="gap-2 font-semibold shadow-md"
                type="button"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="h-4 w-4" />
                Crear primer pool
              </Button>
            }
          />
        ) : !isAdmin && businesses.length === 0 ? (
          <PoolEmptyState
            icon={Building2}
            title="Sin comercios cargados"
            description="Creá un comercio desde el panel principal para poder armar o unirte a un pool cooperativo."
          />
        ) : poolIds.length === 0 ? (
          <PoolEmptyState
            icon={Users}
            title="Aún no estás en ningún pool"
            description="Creá un pool cooperativo, explorá pools cercanos o pedí un enlace de invitación a otro comercio."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  className="gap-2 font-semibold shadow-md"
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  disabled={businessesSansPool.length === 0}
                >
                  <Plus className="h-4 w-4" />
                  Crear mi primer pool
                </Button>
                {businessesSansPool.length > 0 ? (
                  <Button variant="outline" className="gap-2 font-medium" asChild>
                    <Link href="/pools/explore">Explorar pools cercanos</Link>
                  </Button>
                ) : null}
                <Button variant="outline" className="gap-2 font-medium" asChild>
                  <Link href="/pools/join">
                    <Link2 className="h-4 w-4" />
                    Unirme con invitación
                  </Link>
                </Button>
              </div>
            }
          />
        ) : (
          <>
            {poolIds.length > 1 && activePoolId != null && (
              <PoolSelector
                pools={poolIds.map((pid) => {
                  const roster = rosters[pid]
                  const biz = roster?.businesses.length ?? 0
                  const riders = roster?.riders.length ?? 0
                  return {
                    id: pid,
                    name: roster?.pool.name ?? `Pool #${pid}`,
                    stats: `${biz} comercio${biz === 1 ? "" : "s"} · ${riders} repartidor${riders === 1 ? "" : "es"}`,
                  }
                })}
                activePoolId={activePoolId}
                onSelect={setSelectedPoolId}
              />
            )}

            {activePoolId != null && (
              <PoolWorkspace
                poolId={activePoolId}
                roster={rosters[activePoolId]}
                mine={businesses.filter((b) => b.pool_id === activePoolId)}
                isAdminAccount={isAdmin}
                shiftSlots={shiftSlots[activePoolId] ?? []}
                shiftBookings={shiftBookings[activePoolId] ?? []}
                shiftHistory={shiftHistory[activePoolId] ?? []}
                invite={inviteByPool[activePoolId]}
                riderInvite={riderInviteByPool[activePoolId]}
                leaveBizChoice={leaveBizChoiceByPool[activePoolId]}
                busy={busy}
                authFetch={authFetch}
                formatKm={formatKm}
                onLeaveBizChoiceChange={(businessId) =>
                  setLeaveBizChoiceByPool((prev) => ({ ...prev, [activePoolId]: businessId }))
                }
                onGenerateInvite={() => void handleGenerateInvite(activePoolId)}
                onGenerateRiderInvite={() => void handleGenerateRiderInvite(activePoolId)}
                onRemoveFromPool={(kind, memberId) =>
                  setRemovalTarget({ poolId: activePoolId, kind, memberId })
                }
                onLeavePool={() => void handleLeavePool(activePoolId)}
                onCopyInviteLink={copyInviteLink}
                onCopyRiderInviteLink={(token) => copyRiderInviteLink(activePoolId, token)}
                onRosterRefresh={() => void load()}
                initialTab={initialTab}
              />
            )}
          </>
        )}

        {!isAdmin && businessesSansPool.length > 0 && poolIds.length > 0 && (
          <p className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-center text-xs text-muted-foreground">
            Tenés {businessesSansPool.length} comercio{businessesSansPool.length > 1 ? "s" : ""} sin
            pool — podés crear otro con &quot;Nuevo pool&quot;.
          </p>
        )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
          <div className="border-b border-border/60 bg-gradient-to-br from-primary/[0.05] via-card to-secondary/[0.05] px-6 py-5">
            <DialogHeader className="space-y-2 text-left">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                <Users className="h-5 w-5 text-primary" />
              </div>
              <DialogTitle>Crear pool cooperativo</DialogTitle>
              <DialogDescription>
                La cuenta admin gestiona el pool; los comercios se suman después por invitación o solicitud.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="grid gap-4 px-6 py-5">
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="center-lat">Latitud centro</Label>
                <Input
                  id="center-lat"
                  type="number"
                  step="0.000001"
                  value={createCenterLat}
                  onChange={(e) => setCreateCenterLat(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="center-lon">Longitud centro</Label>
                <Input
                  id="center-lon"
                  type="number"
                  step="0.000001"
                  value={createCenterLon}
                  onChange={(e) => setCreateCenterLon(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cash-limit">Tope de efectivo (ARS)</Label>
              <Input
                id="cash-limit"
                type="number"
                min={1}
                value={createCashLimit}
                onChange={(e) => setCreateCashLimit(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Máximo en mano por repartidor (default $500.000).</p>
            </div>
          </div>
          <DialogFooter className="border-t border-border/60 bg-muted/20 px-6 py-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={busy || !isAdmin}
              className="font-semibold shadow-md"
              onClick={() => void handleCreatePool()}
            >
              Crear pool
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={removalTarget != null} onOpenChange={(open) => !open && setRemovalTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Motivo de baja</DialogTitle>
            <DialogDescription>
              Elegí el motivo para quitar a este{" "}
              {removalTarget?.kind === "rider" ? "repartidor" : "comercio"} del pool.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <label className="flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm">
              <input
                type="radio"
                name="removal-reason"
                checked={removalReason === "OPERATIONAL"}
                onChange={() => setRemovalReason("OPERATIONAL")}
              />
              <span>
                <span className="font-semibold">Operativa</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Baja habitual; puede volver a solicitar ingreso más adelante.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm">
              <input
                type="radio"
                name="removal-reason"
                checked={removalReason === "FRAUD"}
                onChange={() => setRemovalReason("FRAUD")}
              />
              <span>
                <span className="font-semibold">Fraude</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Bloquea nuevas solicitudes de ingreso a pools (global).
                </span>
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setRemovalTarget(null)}>
              Cancelar
            </Button>
            <Button type="button" disabled={busy} onClick={() => void confirmRemoval()}>
              Confirmar baja
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CommercePageFrame>
  )
}
