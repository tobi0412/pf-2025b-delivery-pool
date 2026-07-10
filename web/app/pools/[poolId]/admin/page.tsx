"use client"

import { useCallback, useEffect, useMemo, useReducer } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isAdminAccount, isRiderAccount } from "@/lib/auth-roles"
import { Button } from "@/components/ui/button"
import { AlertCircle, ShieldAlert } from "lucide-react"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { PageHeader } from "@/components/PageHeader"
import { PoolEmptyState } from "@/components/pool/pool-ui"
import PoolAdminWorkspace from "@/components/PoolAdminWorkspace"
import { useSafeBack } from "@/lib/use-safe-back"
import {
  initialPoolAdminPageState,
  poolAdminPageReducer,
  type BusinessRow,
} from "./pool-admin-page-state"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

type PoolRosterApi = {
  pool: {
    id: number
    name: string
  }
}

export default function PoolAdminPage() {
  const router = useRouter()
  const params = useParams()
  const poolId = Number(params.poolId)

  const [state, dispatch] = useReducer(poolAdminPageReducer, initialPoolAdminPageState)
  const {
    loading,
    error,
    userEmail,
    businesses,
    selectedBusinessId,
    poolName,
    isAdmin,
    myBusinessIds,
    shiftSlots,
  } = state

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
      dispatch({ type: "set_error", error: "Pool inválido." })
      dispatch({ type: "set_loading", loading: false })
      return
    }
    dispatch({ type: "set_error", error: null })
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
    const adminAccount = isAdminAccount(session.user)
    dispatch({ type: "set_user_email", userEmail: session.user.email ?? null })

    let businessList: BusinessRow[] = []
    if (!adminAccount) {
      const bizRes = await authFetch("/api/businesses")
      if (!bizRes.ok) {
        dispatch({ type: "set_error", error: await bizRes.text() })
        dispatch({ type: "set_loading", loading: false })
        return
      }
      businessList = await bizRes.json()
    }
    const selectedId = businessList.length > 0 ? businessList[0].id : 0
    dispatch({ type: "set_businesses", businesses: businessList, selectedBusinessId: selectedId })

    const mine = businessList.filter((b) => b.pool_id === poolId)
    dispatch({ type: "set_my_business_ids", myBusinessIds: mine.map((b) => b.id) })

    const rosterRes = await authFetch(`/api/pools/${poolId}/roster`)
    if (!rosterRes.ok) {
      dispatch({ type: "set_error", error: await rosterRes.text() })
      dispatch({ type: "set_loading", loading: false })
      return
    }
    const roster: PoolRosterApi = await rosterRes.json()

    if (!adminAccount) {
      dispatch({
        type: "load_roster_success",
        poolName: roster.pool.name,
        isAdmin: false,
        shiftSlots: [],
      })
      return
    }

    const slotsRes = await authFetch(`/api/pools/${poolId}/shift-slots`)
    dispatch({
      type: "load_roster_success",
      poolName: roster.pool.name,
      isAdmin: true,
      shiftSlots: slotsRes.ok ? await slotsRes.json() : [],
    })
  }, [authFetch, poolId, router, validPoolId])

  useEffect(() => {
    void load()
  }, [load])

  if (!validPoolId) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
        <main className="mx-auto max-w-4xl px-4 py-8 md:px-8">
          <PoolEmptyState
            icon={ShieldAlert}
            title="Pool inválido"
            description="El identificador del pool no es válido. Volvé al listado e intentá de nuevo."
            action={
              <Button asChild variant="outline" className="font-medium">
                <Link href="/pools">Volver a pools</Link>
              </Button>
            }
          />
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
        onBusinessChange={(id) => dispatch({ type: "set_selected_business_id", selectedBusinessId: id })}
        onSignOut={handleSignOut}
        role={isAdmin ? "admin" : "business"}
      />

      <main className="mx-auto max-w-4xl flex-1 space-y-8 px-4 py-6 pb-16 md:px-8">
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
          <PoolEmptyState
            icon={ShieldAlert}
            title="Sin permisos de administrador"
            description="Solo la cuenta administradora del pool puede editar esta configuración operativa."
            action={
              <Button asChild variant="outline" className="font-medium">
                <Link href="/pools">Ir a mis pools</Link>
              </Button>
            }
          />
        )}

        {isAdmin && (
          <PoolAdminWorkspace
            poolId={poolId}
            poolName={poolName}
            myBusinessIds={myBusinessIds}
            shiftSlots={shiftSlots}
            authFetch={authFetch}
            onSlotsChange={(slots) => dispatch({ type: "set_shift_slots", shiftSlots: slots })}
            onError={(msg) => dispatch({ type: "set_error", error: msg || null })}
          />
        )}
      </main>
    </div>
  )
}
