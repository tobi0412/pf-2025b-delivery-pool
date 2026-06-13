"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import LiquidationsDashboard from "@/components/LiquidationsDashboard"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { getStoredPoolId, setStoredPoolId } from "@/lib/liquidaciones-preferences"
import { isAdminAccount, isRiderAccount } from "@/lib/auth-roles"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

type BusinessRow = {
  id: number
  name: string
  pool_id: number | null
}

type PoolRoster = {
  pool: {
    id: number
    name: string
  }
  businesses: { id: number; name: string; is_admin?: boolean }[]
}

type PoolOption = {
  id: number
  name: string
  isAdmin: boolean
  myBusinessIds: number[]
}

export default function LiquidacionesPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [role, setRole] = useState<"admin" | "business">("business")
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [businesses, setBusinesses] = useState<BusinessRow[]>([])
  const [pools, setPools] = useState<PoolOption[]>([])
  const [selectedPoolId, setSelectedPoolId] = useState<number | null>(() => getStoredPoolId())

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  const handleSignOut = useCallback(async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
    router.replace("/login")
  }, [router])

  useEffect(() => {
    const run = async () => {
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
      setUserEmail(session.user.email ?? null)
      if (isRiderAccount(session.user)) {
        router.replace("/login?cuenta=repartidor")
        return
      }
      const admin = isAdminAccount(session.user)

      if (admin) {
        const poolsRes = await authFetch("/api/pools")
        if (!poolsRes.ok) {
          setError(await poolsRes.text())
          setLoading(false)
          return
        }
        const adminPools: { id: number; name: string }[] = await poolsRes.json()
        const options: PoolOption[] = adminPools.map((pool) => ({
          id: pool.id,
          name: pool.name ?? `Pool #${pool.id}`,
          isAdmin: true,
          myBusinessIds: [],
        }))
        setBusinesses([])
        setRole("admin")
        setPools(options)
        setSelectedPoolId((prev) => {
          const stored = getStoredPoolId()
          if (stored && options.some((p) => p.id === stored)) return stored
          if (prev && options.some((p) => p.id === prev)) return prev
          return options[0]?.id ?? null
        })
        setLoading(false)
        return
      }

      const businessesRes = await authFetch("/api/businesses")
      if (!businessesRes.ok) {
        setError(await businessesRes.text())
        setLoading(false)
        return
      }
      const biz: BusinessRow[] = await businessesRes.json()
      setBusinesses(biz)

      const poolIds = [...new Set(biz.map((b) => b.pool_id).filter((id): id is number => id != null))]
      const options: PoolOption[] = []
      for (const poolId of poolIds) {
        const rosterRes = await authFetch(`/api/pools/${poolId}/roster`)
        const roster: PoolRoster | null = rosterRes.ok ? await rosterRes.json() : null
        const myBusinessIds = biz.filter((b) => b.pool_id === poolId).map((b) => b.id)
        options.push({
          id: poolId,
          name: roster?.pool.name ?? `Pool #${poolId}`,
          isAdmin: false,
          myBusinessIds,
        })
      }
      setRole("business")
      setPools(options)
      setSelectedPoolId((prev) => {
        const stored = getStoredPoolId()
        if (stored && options.some((p) => p.id === stored)) return stored
        if (prev && options.some((p) => p.id === prev)) return prev
        return options[0]?.id ?? null
      })
      setLoading(false)
    }
    void run()
  }, [authFetch, router])

  const selectedBusinessId = useMemo(() => businesses.find((b) => b.pool_id === selectedPoolId)?.id ?? 0, [
    businesses,
    selectedPoolId,
  ])

  const content = loading ? (
    <Card className="p-10 text-center text-sm text-muted-foreground">Cargando liquidaciones...</Card>
  ) : error ? (
    <Card className="p-6 text-sm text-destructive">{error}</Card>
  ) : (
    <LiquidationsDashboard
      pools={pools}
      selectedPoolId={selectedPoolId}
      onPoolChange={(poolId) => {
        setSelectedPoolId(poolId)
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
