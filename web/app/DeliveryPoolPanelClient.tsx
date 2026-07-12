"use client"

import { useReducer, useEffect, useCallback, useMemo, useEffectEvent, useRef } from "react"
import { useDeliveryRealtime } from "@/hooks/use-delivery-realtime"
import type { BusinessFormFields } from "@/components/CreateBusinessForm"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { fetchPublicPoolGeo } from "@/lib/public-pool-geo"
import { readPendingBusiness, clearPendingBusiness } from "@/lib/pending-business-storage"
import { isRiderAccount } from "@/lib/auth-roles"
import type { ActiveOrder, ActiveOrderBusiness } from "@/lib/active-order"
import { parseActiveOrders } from "@/lib/active-order"
import type { AuthUser as User } from "@/lib/supabase/browser-auth-types"
import { DeliveryPoolPanelView } from "@/components/delivery-pool-panel/DeliveryPoolPanelView"
import {
  type DeliveryPoolPanelDataAction,
  type DeliveryPoolPanelUiAction,
  createInitialDeliveryPoolPanelDataState,
  deliveryPoolPanelDataReducer,
  deliveryPoolPanelUiReducer,
  initialDeliveryPoolPanelUiState,
} from "./delivery-pool-panel-state"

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

type DeliveryPoolPanelClientProps = {
  initialUser: User
}

type AuthApiFetch = (path: string, init?: RequestInit) => Promise<Response>
type DataDispatch = (action: DeliveryPoolPanelDataAction) => void
type UiDispatch = (action: DeliveryPoolPanelUiAction) => void

const ACTIVE_ORDERS_PATH = "/api/orders"

async function fetchActiveOrders(authApiFetch: AuthApiFetch): Promise<ActiveOrder[]> {
  const ordersRes = await authApiFetch(ACTIVE_ORDERS_PATH)
  if (!ordersRes.ok) throw new Error("Error fetching orders")
  return parseActiveOrders(await ordersRes.json())
}

/** Solo lo que afecta markers/rutas del mapa; evita recargar el mapa en cada poll. */
function mapRelevantOrdersFingerprint(orders: ActiveOrder[]): string {
  return orders
    .map(
      (order) =>
        [
          order.id,
          order.status,
          order.rider?.id ?? "",
          order.destination_latitude ?? "",
          order.destination_longitude ?? "",
          order.destination_address,
        ].join(":"),
    )
    .join("|")
}

async function handleSignOut() {
  const sb = getSupabaseBrowserClient()
  if (!sb) return
  await sb.auth.signOut()
}

async function loadInitialDeliveryPoolData({
  user,
  authApiFetch,
  dispatchData,
  dispatchUi,
}: {
  user: User | null
  authApiFetch: AuthApiFetch
  dispatchData: DataDispatch
  dispatchUi: UiDispatch
}) {
  if (!user || isRiderAccount(user)) {
    dispatchUi({ type: "set_loading", loading: false })
    return
  }

  try {
    dispatchUi({ type: "load_start" })

    const [businessesRes, ordersRes] = await Promise.all([
      authApiFetch("/api/businesses"),
      authApiFetch(ACTIVE_ORDERS_PATH),
    ])
    if (!businessesRes.ok) {
      const errorText = await businessesRes.text()
      console.error("Error response:", errorText)
      throw new Error(`Error fetching businesses: ${businessesRes.status} - ${errorText}`)
    }
    if (!ordersRes.ok) throw new Error("Error fetching orders")

    let businessesData: ActiveOrderBusiness[] = await businessesRes.json()
    const activeOrders = parseActiveOrders(await ordersRes.json())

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

    dispatchData({
      type: "load_success",
      businesses: businessesData,
      activeOrders,
      selectedBusinessId: businessesData.length > 0 ? businessesData[0].id : 0,
    })
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Error loading data"
    console.error("[DeliveryPool] Initial data fetch error:", err)
    dispatchUi({ type: "set_error", error: errorMessage })
  } finally {
    dispatchUi({ type: "load_end" })
  }
}

export default function DeliveryPoolPanelClient({ initialUser }: DeliveryPoolPanelClientProps) {
  const [dataState, dispatchData] = useReducer(
    deliveryPoolPanelDataReducer,
    initialUser,
    createInitialDeliveryPoolPanelDataState,
  )
  const [uiState, dispatchUi] = useReducer(deliveryPoolPanelUiReducer, initialDeliveryPoolPanelUiState)

  const { user, businesses, activeOrders, selectedBusinessId, poolOnboardingFilterCircle } = dataState
  const {
    loading,
    error,
    mapRefreshKey,
    createOrderOpen,
    orderToCancel,
    cancellingOrder,
    settlementNotice,
    settlementsRefreshKey,
    markingReadyOrderId,
  } = uiState

  useEffect(() => {
    let cancelled = false
    void fetchPublicPoolGeo(API_CONFIG.baseUrl, DEFAULT_POOL_ID).then((c) => {
      if (!cancelled) dispatchData({ type: "set_pool_onboarding_filter_circle", poolOnboardingFilterCircle: c })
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

  useEffect(() => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      console.warn("Falta configurar NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY.")
      return
    }

    const { data: listener } = sb.auth.onAuthStateChange((_event, session) => {
      dispatchData({ type: "set_user", user: session?.user ?? null })
    })

    return () => {
      listener.subscription.unsubscribe()
    }
  }, [])

  const loadInitialData = useCallback(() => {
    return loadInitialDeliveryPoolData({ user, authApiFetch, dispatchData, dispatchUi })
  }, [user, authApiFetch])

  useEffect(() => {
    void loadInitialData()
  }, [loadInitialData])

  const mapOrdersFingerprintRef = useRef<string | null>(null)

  const refetchActiveOrders = useCallback(async () => {
    try {
      if (!user) return
      const activeOrders = await fetchActiveOrders(authApiFetch)
      dispatchData({ type: "set_active_orders", activeOrders })
      const fingerprint = mapRelevantOrdersFingerprint(activeOrders)
      if (mapOrdersFingerprintRef.current === null) {
        mapOrdersFingerprintRef.current = fingerprint
      } else if (mapOrdersFingerprintRef.current !== fingerprint) {
        mapOrdersFingerprintRef.current = fingerprint
      }
      // El recorrido del pool puede cambiar por pedidos de otros locales; refrescar mapa en soft.
      dispatchUi({ type: "increment_map_refresh_key" })
      dispatchUi({ type: "increment_settlements_refresh_key" })
    } catch (e) {
      console.error("[DeliveryPool] refetch orders:", e)
    }
  }, [user, authApiFetch])

  useDeliveryRealtime(refetchActiveOrders)

  const refetchActiveOrdersEvent = useEffectEvent(refetchActiveOrders)

  useEffect(() => {
    if (!user) return
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refetchActiveOrdersEvent()
      }
    }, 12_000)
    return () => clearInterval(timer)
  }, [user])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        dispatchUi({ type: "increment_settlements_refresh_key" })
      }
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [])

  const handleBusinessChange = (id: number) => {
    dispatchData({ type: "set_selected_business_id", selectedBusinessId: id })
  }

  const handleMarkReady = async (orderId: number) => {
    if (markingReadyOrderId != null) return
    dispatchUi({ type: "mark_ready_start", orderId })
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
      // Por si la asignación termina justo después del primer refetch.
      window.setTimeout(() => {
        void refetchActiveOrders()
      }, 1200)
      window.setTimeout(() => {
        void refetchActiveOrders()
      }, 2800)
    } catch (err) {
      dispatchUi({
        type: "set_error",
        error: err instanceof Error ? err.message : "No se pudo marcar como listo",
      })
    } finally {
      dispatchUi({ type: "mark_ready_end" })
    }
  }

  const handleConfirmCancelOrder = async () => {
    if (!orderToCancel) return
    dispatchUi({ type: "cancel_order_start" })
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
      dispatchUi({ type: "cancel_order_success" })
      await refetchActiveOrders()
    } catch (err) {
      const message = err instanceof Error ? err.message : "No se pudo cancelar el pedido"
      dispatchUi({ type: "set_error", error: message })
    } finally {
      dispatchUi({ type: "cancel_order_end" })
    }
  }

  return (
    <DeliveryPoolPanelView
      apiBaseUrl={API_CONFIG.baseUrl}
      geoapifyApiKey={GEOAPIFY_API_KEY}
      defaultPoolId={DEFAULT_POOL_ID}
      userEmail={user?.email ?? ""}
      businesses={businesses}
      selectedBusinessId={selectedBusinessId}
      selectedPoolId={selectedPoolId}
      activeOrdersFiltered={activeOrdersFiltered}
      activeOrders={activeOrders}
      loading={loading}
      error={error}
      mapRefreshKey={mapRefreshKey}
      createOrderOpen={createOrderOpen}
      orderToCancel={orderToCancel}
      cancellingOrder={cancellingOrder}
      settlementNotice={settlementNotice}
      settlementsRefreshKey={settlementsRefreshKey}
      markingReadyOrderId={markingReadyOrderId}
      onboardingBusinessInitial={onboardingBusinessInitial}
      poolOnboardingFilterCircle={poolOnboardingFilterCircle}
      authApiFetch={authApiFetch}
      onBusinessChange={handleBusinessChange}
      onSignOut={handleSignOut}
      onSetError={(message) => dispatchUi({ type: "set_error", error: message })}
      onOnboardingSuccess={async () => {
        dispatchUi({ type: "set_error", error: null })
        try {
          const [businessesRes, orders] = await Promise.all([
            authApiFetch("/api/businesses"),
            fetchActiveOrders(authApiFetch).catch(() => [] as ActiveOrder[]),
          ])
          if (!businessesRes.ok) return
          const d: ActiveOrderBusiness[] = await businessesRes.json()
          dispatchData({
            type: "onboarding_success",
            businesses: d,
            activeOrders: orders,
          })
        } catch (e) {
          console.error(e)
        }
      }}
      onCreateOrderOpenChange={(open) => dispatchUi({ type: "set_create_order_open", createOrderOpen: open })}
      onSettlementAction={(message) => {
        dispatchUi({ type: "set_settlement_notice", settlementNotice: message })
        dispatchUi({ type: "increment_settlements_refresh_key" })
      }}
      onMarkReady={(id) => void handleMarkReady(id)}
      onCancelOrder={(order) => dispatchUi({ type: "set_order_to_cancel", orderToCancel: order })}
      onOrdersRefetch={refetchActiveOrders}
      onCancelDialogOpenChange={(open) =>
        !open && !cancellingOrder && dispatchUi({ type: "set_order_to_cancel", orderToCancel: null })
      }
      onConfirmCancelOrder={handleConfirmCancelOrder}
    />
  )
}
