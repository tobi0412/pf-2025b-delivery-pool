"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isRiderAccount } from "@/lib/auth-roles"
import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { AlertCircle } from "lucide-react"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { PageHeader } from "@/components/PageHeader"
import PoolAdminWorkspace from "@/components/PoolAdminWorkspace"
import { useSafeBack } from "@/lib/use-safe-back"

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
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [businesses, setBusinesses] = useState<BusinessRow[]>([])
  const [selectedBusinessId, setSelectedBusinessId] = useState<number>(0)
  const [poolName, setPoolName] = useState<string>("")
  const [isAdmin, setIsAdmin] = useState(false)
  const [myBusinessIds, setMyBusinessIds] = useState<number[]>([])
  const [shiftSlots, setShiftSlots] = useState<ShiftSlotRow[]>([])

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])
  const goBack = useSafeBack("/pools")

  const validPoolId = useMemo(() => Number.isFinite(poolId) && poolId > 0, [poolId])

  const handleSignOut = async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
    router.replace("/login")
  }

  const load = useCallback(async () => {
    if (!validPoolId) {
      setError("Pool inválido.")
      setLoading(false)
      return
    }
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
    setUserEmail(session.user.email ?? null)

    const bizRes = await authFetch("/api/businesses")
    if (!bizRes.ok) {
      setError(await bizRes.text())
      setLoading(false)
      return
    }
    const businessList: BusinessRow[] = await bizRes.json()
    setBusinesses(businessList)
    if (businessList.length === 1) {
      setSelectedBusinessId(businessList[0].id)
    } else if (businessList.length > 1) {
      setSelectedBusinessId(businessList[0].id)
    }

    const mine = businessList.filter((b) => b.pool_id === poolId)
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
      <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
        <main className="mx-auto max-w-3xl px-4 py-8 md:px-8">
          <Card className="border-2 border-primary/20 p-6 shadow-xl">
            <p className="text-destructive">Identificador de pool inválido.</p>
            <Button asChild variant="outline" className="mt-4 font-semibold shadow-md">
              <Link href="/pools">Volver a pools</Link>
            </Button>
          </Card>
        </main>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background">
        <p className="text-sm text-muted-foreground">Cargando configuración…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
      <CommerceAppHeader
        email={userEmail}
        businesses={businesses}
        selectedBusinessId={selectedBusinessId}
        onBusinessChange={setSelectedBusinessId}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto max-w-3xl flex-1 space-y-8 px-4 py-6 pb-16 md:px-8">
        <PageHeader
          title="Editar configuración"
          description={
            poolName
              ? `${poolName} — parámetros operativos del pool cooperativo`
              : `Pool #${poolId} — parámetros operativos del pool cooperativo`
          }
          onBack={goBack}
        />

        {error && (
          <div className="flex items-start gap-3 rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-destructive backdrop-blur-sm">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Error</p>
              <p className="text-sm">{error}</p>
            </div>
          </div>
        )}

        {!isAdmin && !error && (
          <Card className="border-2 border-primary/20 p-8 text-center shadow-xl">
            <p className="font-bold text-foreground">Sin permisos de administrador</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Solo el comercio administrador del pool puede editar esta configuración.
            </p>
            <Button asChild variant="outline" className="mt-4 font-semibold shadow-md">
              <Link href="/pools">Ir a mis pools</Link>
            </Button>
          </Card>
        )}

        {isAdmin && (
          <PoolAdminWorkspace
            poolId={poolId}
            poolName={poolName}
            myBusinessIds={myBusinessIds}
            shiftSlots={shiftSlots}
            authFetch={authFetch}
            onSlotsChange={setShiftSlots}
            onError={(msg) => setError(msg || null)}
          />
        )}
      </main>
    </div>
  )
}
