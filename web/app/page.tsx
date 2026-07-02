"use client"

import type React from "react"
import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useDeliveryRealtime } from "@/hooks/use-delivery-realtime"
import { AlertCircle } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { GeoapifyContext } from "@geoapify/react-geocoder-autocomplete"
import "@geoapify/geocoder-autocomplete/styles/minimal.css"
import { CreateBusinessForm, type BusinessFormFields } from "@/components/CreateBusinessForm"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { fetchPublicPoolGeo, type PoolGeoCircle } from "@/lib/public-pool-geo"
import { readPendingBusiness, clearPendingBusiness } from "@/lib/pending-business-storage"
import { isAdminAccount, isRiderAccount } from "@/lib/auth-roles"
import type { ActiveOrder, ActiveOrderBusiness } from "@/lib/active-order"
import { isActiveOrderStatus } from "@/lib/active-order"
import type { AuthUser as User } from "@/lib/supabase/browser-auth-types"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { CommerceContextBar } from "@/components/CommerceContextBar"
import { CreateOrderSheet } from "@/components/CreateOrderSheet"
import { OperationsDashboard } from "@/components/OperationsDashboard"
import { PendingCashSettlementsBanner } from "@/components/PendingCashSettlementsBanner"
import { PendingDailyCashCompensationBanner } from "@/components/PendingDailyCashCompensationBanner"

const API_CONFIG = {
  baseUrl:
    typeof window !== "undefined"
      ? (window as any).__DELIVERY_API_BASE_URL ||
        (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) ||
        "http://localhost:8080"
      : "http://localhost:8080",
}

// Geoapify API Key - puede configurarse mediante variable de entorno
const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

const DEFAULT_POOL_ID = Number(process.env.NEXT_PUBLIC_DEFAULT_POOL_ID) || 1

export default function DeliveryPoolPanel() {
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [businesses, setBusinesses] = useState<ActiveOrderBusiness[]>([])
  const [activeOrders, setActiveOrders] = useState<ActiveOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedBusinessId, setSelectedBusinessId] = useState<number>(0)
  const [mapRefreshKey, setMapRefreshKey] = useState(0)
  const [createOrderOpen, setCreateOrderOpen] = useState(false)
  const [poolOnboardingFilterCircle, setPoolOnboardingFilterCircle] = useState<PoolGeoCircle | null>(null)
  const [orderToCancel, setOrderToCancel] = useState<ActiveOrder | null>(null)
  const [cancellingOrder, setCancellingOrder] = useState(false)
  const [settlementNotice, setSettlementNotice] = useState<string | null>(null)
  const [settlementsRefreshKey, setSettlementsRefreshKey] = useState(0)
  const [markingReadyOrderId, setMarkingReadyOrderId] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchPublicPoolGeo(API_CONFIG.baseUrl, DEFAULT_POOL_ID).then((c) => {
      if (!cancelled) setPoolOnboardingFilterCircle(c)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const authApiFetch = useCallback((path: string, init?: RequestInit) => {
    return apiFetch(path, init, { baseUrl: API_CONFIG.baseUrl })
  }, [])

  const onboardingBusinessInitial = useMemo((): Partial<BusinessFormFields> | undefined => {
    const p = readPendingBusiness()
    const merged: Partial<BusinessFormFields> = {
      name: p?.name,
      address: p?.address,
      phone: p?.phone,
      email: p?.email ?? user?.email ?? undefined,
      latitude: p?.latitude,
      longitude: p?.longitude,
    }
    const hasAny = Boolean(merged.name || merged.address || merged.phone || merged.email)
    return hasAny ? merged : user?.email ? { email: user.email } : undefined
  }, [user?.email])

  // Filter active orders by selected business
  const activeOrdersFiltered =
    selectedBusinessId > 0
      ? activeOrders.filter((order) => order.business.id === selectedBusinessId)
      : []

  const selectedPoolId =
    businesses.find((b) => b.id === selectedBusinessId)?.pool_id ?? null

  const parseActiveOrders = (ordersData: unknown): ActiveOrder[] => {
    if (!Array.isArray(ordersData)) return []
    return ordersData.filter((o: ActiveOrder) => isActiveOrderStatus(o.status))
  }

  useEffect(() => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setSessionLoading(false)
      console.warn("Falta configurar NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY.")
      return
    }

    getSupabaseSession(sb).then((session) => {
      setUser(session?.user ?? null)
      setSessionLoading(false)
    }).catch((err) => {
      console.warn(err instanceof Error ? err.message : "No se pudo leer la sesión.")
      setUser(null)
      setSessionLoading(false)
    })

    const { data: listener } = sb.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })

    return () => {
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (sessionLoading) return
    if (!user) {
      router.replace("/login")
      return
    }
    if (isRiderAccount(user)) {
      const sb = getSupabaseBrowserClient()
      void sb?.auth.signOut()
      router.replace("/login?cuenta=repartidor")
    } else if (isAdminAccount(user)) {
      router.replace("/pools")
    }
  }, [sessionLoading, user, router])

  useEffect(() => {
    if (sessionLoading || !user || isRiderAccount(user)) {
      setLoading(false)
      return
    }

    const fetchInitialData = async () => {
      try {
        setLoading(true)
        setError(null)

        const businessesRes = await authApiFetch("/api/businesses")
        if (!businessesRes.ok) {
          const errorText = await businessesRes.text()
          console.error("Error response:", errorText)
          throw new Error(`Error fetching businesses: ${businessesRes.status} - ${errorText}`)
        }
        let businessesData: ActiveOrderBusiness[] = await businessesRes.json()

        if (Array.isArray(businessesData) && businessesData.length === 0) {
          const pending = readPendingBusiness()
          if (pending) {
            try {
              const sync = await authApiFetch("/api/businesses", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: pending.name,
                  address: pending.address,
                  email: (pending.email || user.email || "").trim(),
                  phone: pending.phone,
                  payout_cbu: pending.payout_cbu,
                  payout_alias: pending.payout_alias || null,
                  active: true,
                  pool_id: DEFAULT_POOL_ID,
                  ...(pending.latitude != null && pending.longitude != null
                    ? { latitude: pending.latitude, longitude: pending.longitude }
                    : {}),
                }),
              })
              if (sync.ok) {
                clearPendingBusiness()
                const again = await authApiFetch("/api/businesses")
                if (again.ok) {
                  businessesData = await again.json()
                }
              }
            } catch {
              /* pending sigue guardado para un próximo intento */
            }
          }
        }

        setBusinesses(businessesData)

        const ordersRes = await authApiFetch("/api/orders")
        if (!ordersRes.ok) throw new Error("Error fetching orders")
        const ordersData = await ordersRes.json()

        setActiveOrders(parseActiveOrders(ordersData))

        if (businessesData.length > 0) {
          setSelectedBusinessId(businessesData[0].id)
        } else {
          setSelectedBusinessId(0)
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Error loading data"
        console.error("[DeliveryPool] Initial data fetch error:", err)
        setError(errorMessage)
      } finally {
        setLoading(false)
      }
    }

    fetchInitialData()
  }, [sessionLoading, user, authApiFetch])

  const refetchActiveOrders = useCallback(async () => {
    try {
      if (!user) return
      const ordersRes = await authApiFetch("/api/orders")
      if (!ordersRes.ok) return
      const ordersData = await ordersRes.json()
      setActiveOrders(parseActiveOrders(ordersData))
      setMapRefreshKey((k) => k + 1)
      setSettlementsRefreshKey((k) => k + 1)
    } catch (e) {
      console.error("[DeliveryPool] refetch orders:", e)
    }
  }, [user, authApiFetch])

  useDeliveryRealtime(refetchActiveOrders)

  useEffect(() => {
    if (!user) return
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refetchActiveOrders()
      }
    }, 12_000)
    return () => clearInterval(timer)
  }, [user, refetchActiveOrders])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setSettlementsRefreshKey((k) => k + 1)
      }
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [])

  const handleBusinessChange = (id: number) => {
    setSelectedBusinessId(id)
  }

  const handleSignOut = async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
  }

  const handleMarkReady = async (orderId: number) => {
    if (markingReadyOrderId != null) return
    setMarkingReadyOrderId(orderId)
    setError(null)
    try {
      const res = await authApiFetch(`/api/orders/${orderId}/mark-ready`, { method: "POST" })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(text || "No se pudo marcar el pedido como listo")
      }
      if (selectedPoolId != null) {
        await authApiFetch(`/api/pools/${selectedPoolId}/planning/run`, { method: "POST" })
      }
      await refetchActiveOrders()
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo marcar como listo")
    } finally {
      setMarkingReadyOrderId(null)
    }
  }

  const handleConfirmCancelOrder = async () => {
    if (!orderToCancel) return
    setCancellingOrder(true)
    setError(null)
    try {
      const res = await authApiFetch(`/api/orders/${orderToCancel.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED" }),
      })
      if (!res.ok) {
        let message = "No se pudo cancelar el pedido"
        const text = await res.text()
        if (text) {
          try {
            const body = JSON.parse(text) as { message?: string }
            if (body.message) message = body.message
          } catch {
            message = text
          }
        }
        throw new Error(message)
      }
      setOrderToCancel(null)
      await refetchActiveOrders()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo cancelar el pedido"
      setError(message)
    } finally {
      setCancellingOrder(false)
    }
  }

  if (sessionLoading || !user) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Verificando sesión...</p>
        </div>
      </div>
    )
  }

  if (isRiderAccount(user)) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Esta sesión es de repartidor. Redirigiendo a la pantalla correcta…</p>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Cargando...</p>
        </div>
      </div>
    )
  }

  if (businesses.length === 0) {
    return (
      <GeoapifyContext apiKey={GEOAPIFY_API_KEY}>
        <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
          <CommerceAppHeader email={user.email} businesses={[]} onSignOut={handleSignOut} />
          <main className="p-4 pb-10 md:p-8">
            <div className="mx-auto max-w-xl space-y-6">
            <p className="text-sm text-muted-foreground">
              Completá el alta de tu comercio para ver pedidos y el mapa.
            </p>
            {error && (
              <div className="p-3 text-sm text-destructive border border-destructive/30 rounded-lg bg-destructive/5">
                {error}
              </div>
            )}
            <CreateBusinessForm
              initialValues={onboardingBusinessInitial}
              onError={setError}
              apiBaseUrl={API_CONFIG.baseUrl}
              geoapifyApiKey={GEOAPIFY_API_KEY}
              defaultPoolId={DEFAULT_POOL_ID}
              poolAddressFilterCircle={poolOnboardingFilterCircle}
              onSuccess={async () => {
                setError(null)
                try {
                  const r = await authApiFetch("/api/businesses")
                  if (!r.ok) return
                  const d: ActiveOrderBusiness[] = await r.json()
                  setBusinesses(d)
                  if (d.length > 0) {
                    setSelectedBusinessId(d[0].id)
                    const ordersRes = await authApiFetch("/api/orders")
                    if (ordersRes.ok) {
                      setActiveOrders(parseActiveOrders(await ordersRes.json()))
                    }
                  }
                } catch (e) {
                  console.error(e)
                }
              }}
            />
            </div>
          </main>
        </div>
      </GeoapifyContext>
    )
  }

  return (
    <GeoapifyContext apiKey={GEOAPIFY_API_KEY}>
      <div className="min-h-screen bg-gradient-to-br from-background via-muted/30 to-background lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden">
        <CommerceAppHeader
          email={user.email}
          businesses={businesses}
          selectedBusinessId={selectedBusinessId}
          onBusinessChange={handleBusinessChange}
          onSignOut={handleSignOut}
        />

        <CommerceContextBar
          businesses={businesses}
          selectedBusinessId={selectedBusinessId}
          onBusinessChange={handleBusinessChange}
          onCreateOrder={() => setCreateOrderOpen(true)}
        />

        <main className="mx-auto w-full max-w-7xl px-4 py-4 pb-10 md:px-8 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden lg:pb-4">
          {error ? (
            <div className="mb-3 flex shrink-0 items-start gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-4 text-destructive backdrop-blur-sm">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Error</p>
                <p className="text-sm">{error}</p>
              </div>
            </div>
          ) : null}

          {settlementNotice ? (
            <div className="mb-3 shrink-0 rounded-lg border border-emerald-300/40 bg-emerald-50/80 px-4 py-2 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/20 dark:text-emerald-100">
              {settlementNotice}
            </div>
          ) : null}

          {selectedBusinessId > 0 && selectedPoolId != null ? (
            <PendingDailyCashCompensationBanner
              authFetch={authApiFetch}
              poolId={selectedPoolId}
              selectedBusinessId={selectedBusinessId}
              refreshKey={settlementsRefreshKey}
              onAction={(message) => {
                setSettlementNotice(message)
                setSettlementsRefreshKey((k) => k + 1)
              }}
            />
          ) : null}

          {selectedBusinessId > 0 ? (
            <PendingCashSettlementsBanner
              authFetch={authApiFetch}
              selectedBusinessId={selectedBusinessId}
              refreshKey={settlementsRefreshKey}
              onAction={(message) => {
                setSettlementNotice(message)
                setSettlementsRefreshKey((k) => k + 1)
              }}
            />
          ) : null}

          <div className="lg:min-h-0 lg:flex-1">
          <OperationsDashboard
            orders={activeOrdersFiltered}
            selectedBusinessId={selectedBusinessId}
            hasMultipleBusinesses={businesses.length > 1}
            poolId={selectedPoolId}
            apiBaseUrl={API_CONFIG.baseUrl}
            geoapifyApiKey={GEOAPIFY_API_KEY}
            mapRefreshKey={mapRefreshKey}
            markingReadyOrderId={markingReadyOrderId}
            onMarkReady={(id) => void handleMarkReady(id)}
            onCancelOrder={setOrderToCancel}
            onCreateOrder={() => setCreateOrderOpen(true)}
            authApiFetch={authApiFetch}
            onOrdersRefetch={refetchActiveOrders}
          />
          </div>
        </main>

        <CreateOrderSheet
          open={createOrderOpen}
          onOpenChange={setCreateOrderOpen}
          selectedBusinessId={selectedBusinessId}
          apiBaseUrl={API_CONFIG.baseUrl}
          geoapifyApiKey={GEOAPIFY_API_KEY}
          onError={setError}
          onSuccess={() => void refetchActiveOrders()}
        />

        <AlertDialog
          open={orderToCancel != null}
          onOpenChange={(open) => !open && !cancellingOrder && setOrderToCancel(null)}
        >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cancelar este pedido?</AlertDialogTitle>
            <AlertDialogDescription>
              {orderToCancel ? (
                <>
                  Se cancelará <span className="font-medium text-foreground">{orderToCancel.description}</span> hacia{" "}
                  {orderToCancel.destination_address}. Esta acción no se puede deshacer.
                  {orderToCancel.status === "ASSIGNED" && (
                    <span className="mt-2 block">El repartidor asignado dejará de tener este pedido en su ruta.</span>
                  )}
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancellingOrder}>Volver</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancellingOrder}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmCancelOrder()
              }}
            >
              {cancellingOrder ? "Cancelando…" : "Cancelar pedido"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>
    </GeoapifyContext>
  )
}
