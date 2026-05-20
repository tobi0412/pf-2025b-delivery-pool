"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isRiderAccount } from "@/lib/auth-roles"
import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { ArrowLeft, Settings2 } from "lucide-react"
import PoolHonorarioConfigSection from "@/components/PoolHonorarioConfigSection"
import PoolPayoutSection from "@/components/PoolPayoutSection"
import PoolLiquidationsSection from "@/components/PoolLiquidationsSection"
import PoolIncidentsSection from "@/components/PoolIncidentsSection"
import PoolComplianceSection from "@/components/PoolComplianceSection"
import PoolShiftSlotsAdminSection from "@/components/PoolShiftSlotsAdminSection"
import PoolRadiusConfigSection from "@/components/PoolRadiusConfigSection"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

type BusinessRow = { id: number; name: string; pool_id: number | null }

type PoolRosterApi = {
  pool: {
    id: number
    name: string
    admin_business_id: number | null
  }
}

export default function PoolAdminPage() {
  const router = useRouter()
  const params = useParams()
  const poolId = Number(params.poolId)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [poolName, setPoolName] = useState<string>("")
  const [isAdmin, setIsAdmin] = useState(false)
  const [myBusinessIds, setMyBusinessIds] = useState<number[]>([])
  const [shiftSlots, setShiftSlots] = useState<ShiftSlotRow[]>([])

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  const validPoolId = useMemo(() => Number.isFinite(poolId) && poolId > 0, [poolId])

  const load = useCallback(async () => {
    if (!validPoolId) {
      setError("Pool inválido.")
      setLoading(false)
      return
    }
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

    const bizRes = await authFetch("/api/businesses")
    if (!bizRes.ok) {
      setError(await bizRes.text())
      setLoading(false)
      return
    }
    const businesses: BusinessRow[] = await bizRes.json()
    const mine = businesses.filter((b) => b.pool_id === poolId)
    setMyBusinessIds(mine.map((b) => b.id))

    const rosterRes = await authFetch(`/api/pools/${poolId}/roster`)
    if (!rosterRes.ok) {
      setError(await rosterRes.text())
      setLoading(false)
      return
    }
    const roster: PoolRosterApi = await rosterRes.json()
    setPoolName(roster.pool.name)
    const adminHere =
      roster.pool.admin_business_id != null && mine.some((b) => b.id === roster.pool.admin_business_id)
    setIsAdmin(adminHere)

    if (!adminHere) {
      setLoading(false)
      return
    }

    const slotsRes = await authFetch(`/api/pools/${poolId}/shift-slots`)
    if (slotsRes.ok) {
      setShiftSlots(await slotsRes.json())
    }
    setLoading(false)
  }, [authFetch, poolId, router, validPoolId])

  useEffect(() => {
    void load()
  }, [load])

  if (!validPoolId) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p className="text-destructive">Identificador de pool inválido.</p>
        <Button asChild variant="link" className="mt-2 px-0">
          <Link href="/pools">Volver a pools</Link>
        </Button>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="gap-2 -ml-2 mb-1">
            <Link href="/pools">
              <ArrowLeft className="h-4 w-4" />
              Volver al pool
            </Link>
          </Button>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Settings2 className="h-6 w-6 text-muted-foreground" />
            Administrar pool
          </h1>
          <p className="text-sm text-muted-foreground">
            {poolName ? poolName : `Pool #${poolId}`} — honorarios, franjas y datos de cobro
          </p>
        </div>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {!loading && !isAdmin && !error && (
        <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
          <p className="text-sm">No tenés permisos de administrador en este pool.</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/pools">Ir a mis pools</Link>
          </Button>
        </div>
      )}

      {!loading && isAdmin && (
        <div className="space-y-8">
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <PoolRadiusConfigSection poolId={poolId} authFetch={authFetch} />
          </section>

          <section className="rounded-2xl border bg-card p-5 shadow-sm space-y-4">
            <PoolHonorarioConfigSection poolId={poolId} isAdmin authFetch={authFetch} />
          </section>

          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <PoolPayoutSection
              poolId={poolId}
              isAdmin
              isBusinessMember={myBusinessIds.length > 0}
              authFetch={authFetch}
              mode="admin-config"
            />
          </section>

          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <PoolShiftSlotsAdminSection
              poolId={poolId}
              slots={shiftSlots}
              onSlotsChange={setShiftSlots}
              authFetch={authFetch}
              onError={(msg) => setError(msg || null)}
            />
          </section>

          <section className="rounded-2xl border bg-card p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Liquidaciones</h2>
              <p className="text-xs text-muted-foreground mt-1">
                Los períodos se generan y cierran automáticamente. Podés registrar ajustes manuales de honorario.
              </p>
            </div>
            <Separator />
            <PoolLiquidationsSection
              poolId={poolId}
              isAdmin
              myBusinessIds={myBusinessIds}
              authFetch={authFetch}
              allowManualAdjustments
            />
          </section>

          <PoolIncidentsSection poolId={poolId} authFetch={authFetch} />
          <PoolComplianceSection poolId={poolId} authFetch={authFetch} />
        </div>
      )}
    </main>
  )
}
