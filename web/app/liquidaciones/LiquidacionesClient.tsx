"use client"

import { useCallback, useEffect, useMemo, useReducer } from "react"
import { useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import LiquidationsDashboard from "@/components/LiquidationsDashboard"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { getStoredPoolId, setStoredPoolId } from "@/lib/liquidaciones-preferences"
import { isAdminAccount } from "@/lib/auth-roles"
import type { AuthUser } from "@/lib/supabase/browser-auth-types"
import {
  createInitialLiquidacionesPageState,
  liquidacionesPageReducer,
  type BusinessRow,
  type PoolOption,
} from "./liquidaciones-page-state"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

type PoolRoster = {
  pool: {
    id: number
    name: string
  }
  businesses: { id: number; name: string; is_admin?: boolean }[]
}

type LiquidacionesClientProps = {
  initialUser: AuthUser
}

function resolveSelectedPoolId(options: PoolOption[], prev: number | null): number | null {
  const stored = getStoredPoolId()
  if (stored && options.some((p) => p.id === stored)) return stored
  if (prev && options.some((p) => p.id === prev)) return prev
  return options[0]?.id ?? null
}

export default function LiquidacionesClient({ initialUser }: LiquidacionesClientProps) {
  const router = useRouter()
  const [state, dispatch] = useReducer(
    liquidacionesPageReducer,
    createInitialLiquidacionesPageState(initialUser.email ?? null, getStoredPoolId()),
  )
  const { loading, error, role, userEmail, businesses, pools, selectedPoolId } = state

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  const handleSignOut = useCallback(async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
    router.replace("/login")
  }, [router])

  const loadLiquidacionesData = useCallback(async () => {
    const admin = isAdminAccount(initialUser)

    if (admin) {
      const poolsRes = await authFetch("/api/pools")
      if (!poolsRes.ok) {
        dispatch({ type: "set_error", error: await poolsRes.text() })
        dispatch({ type: "set_loading", loading: false })
        return
      }
      const adminPools: { id: number; name: string }[] = await poolsRes.json()
      const options: PoolOption[] = adminPools.map((pool) => ({
        id: pool.id,
        name: pool.name ?? `Pool #${pool.id}`,
        isAdmin: true,
        myBusinessIds: [],
      }))
      dispatch({
        type: "load_admin_success",
        pools: options,
        selectedPoolId: resolveSelectedPoolId(options, null),
      })
      return
    }

    const businessesRes = await authFetch("/api/businesses")
    if (!businessesRes.ok) {
      dispatch({ type: "set_error", error: await businessesRes.text() })
      dispatch({ type: "set_loading", loading: false })
      return
    }
    const biz: BusinessRow[] = await businessesRes.json()

    const poolIds = [...new Set(biz.map((b) => b.pool_id).filter((id): id is number => id != null))]
    const options: PoolOption[] = await Promise.all(
      poolIds.map(async (poolId) => {
        const rosterRes = await authFetch(`/api/pools/${poolId}/roster`)
        const roster: PoolRoster | null = rosterRes.ok ? await rosterRes.json() : null
        const myBusinessIds = biz.filter((b) => b.pool_id === poolId).map((b) => b.id)
        return {
          id: poolId,
          name: roster?.pool.name ?? `Pool #${poolId}`,
          isAdmin: false,
          myBusinessIds,
        }
      }),
    )
    dispatch({
      type: "load_business_success",
      businesses: biz,
      pools: options,
      selectedPoolId: resolveSelectedPoolId(options, null),
    })
  }, [authFetch, initialUser])

  useEffect(() => {
    void loadLiquidacionesData()
  }, [loadLiquidacionesData])

  const selectedBusinessId = useMemo(() => businesses.find((b) => b.pool_id === selectedPoolId)?.id ?? 0, [
    businesses,
    selectedPoolId,
  ])

  const content = loading ? (
    <Card className="flex flex-col items-center justify-center gap-3 p-10 text-center" role="status" aria-live="polite">
      <Spinner className="h-8 w-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Cargando liquidaciones…</p>
    </Card>
  ) : error ? (
    <Card className="p-6 text-sm text-destructive">{error}</Card>
  ) : (
    <LiquidationsDashboard
      pools={pools}
      selectedPoolId={selectedPoolId}
      onPoolChange={(poolId) => {
        dispatch({ type: "set_selected_pool_id", selectedPoolId: poolId })
        setStoredPoolId(poolId)
      }}
      authFetch={authFetch}
      role={role}
    />
  )

  return (
    <CommercePageFrame
      email={userEmail}
      businesses={businesses}
      selectedBusinessId={selectedBusinessId}
      onSignOut={handleSignOut}
      maxWidth="7xl"
      role={role}
    >
      {content}
    </CommercePageFrame>
  )
}
