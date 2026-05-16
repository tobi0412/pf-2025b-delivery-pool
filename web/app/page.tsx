"use client"

import type React from "react"
import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useDeliveryRealtime } from "@/hooks/use-delivery-realtime"
import { AlertCircle, Truck, MapPin, Store, Package, Map as MapIcon, Phone, Clock, CreditCard, Route, RefreshCw, Users } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { GeoapifyContext } from "@geoapify/react-geocoder-autocomplete"
import "@geoapify/geocoder-autocomplete/styles/minimal.css"
import { CreateOrderForm } from "@/components/CreateOrderForm"
import { CreateBusinessForm, type BusinessFormFields } from "@/components/CreateBusinessForm"
import { MapView } from "@/components/MapView"
import { Button } from "@/components/ui/button"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { persistResolvedMapPositionIfNeeded } from "@/lib/persist-geocoded-coords"
import { resolveMapPositionWithOptionalGeocode } from "@/lib/resolve-map-position"
import { fetchPublicPoolGeo, type PoolGeoCircle } from "@/lib/public-pool-geo"
import { readPendingBusiness, clearPendingBusiness } from "@/lib/pending-business-storage"
import { isRiderAccount } from "@/lib/auth-roles"
import type { User } from "@supabase/supabase-js"
import { UserAccountMenu } from "@/components/UserAccountMenu"

// Type definitions - consistent with backend
interface Business {
  id: number
  name: string
  address: string
  latitude?: number | null
  longitude?: number | null
}

type OrderStatus = "PENDING" | "ASSIGNED" | "IN_TRAVEL" | "DELIVERED" | "CANCELLED"

interface Order {
  id: number
  description: string
  destination_address: string
  destination_latitude?: number | null
  destination_longitude?: number | null
  status: OrderStatus
  business: Business
  rider: { id: number; name: string } | null
  amount: number
  creation_date: string
  notes: string | null
  client_phone?: string
  estimated_ready_time?: string | null
  payment_method?: string
}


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
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [activeOrders, setActiveOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedBusinessId, setSelectedBusinessId] = useState<number>(0)
  const [assigningOrders, setAssigningOrders] = useState(false)
  const [mapRefreshKey, setMapRefreshKey] = useState(0)
  const [activeTab, setActiveTab] = useState<string>("orders")
  const [poolOnboardingFilterCircle, setPoolOnboardingFilterCircle] = useState<PoolGeoCircle | null>(null)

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
  const activeOrdersFiltered = selectedBusinessId > 0
    ? activeOrders.filter((order) => order.business.id === selectedBusinessId)
    : []

  useEffect(() => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setSessionLoading(false)
      console.warn("Falta configurar NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY.")
      return
    }

    sb.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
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
        let businessesData: Business[] = await businessesRes.json()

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

        const activeOrdersData = Array.isArray(ordersData)
          ? ordersData.filter(
              (o: Order) =>
                o.status === "PENDING" || o.status === "ASSIGNED" || o.status === "IN_TRAVEL"
            )
          : []
        setActiveOrders(activeOrdersData)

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
      const activeOrdersData = Array.isArray(ordersData)
        ? ordersData.filter(
            (o: Order) =>
              o.status === "PENDING" || o.status === "ASSIGNED" || o.status === "IN_TRAVEL"
          )
        : []
      setActiveOrders(activeOrdersData)
      setMapRefreshKey((k) => k + 1)
    } catch (e) {
      console.error("[DeliveryPool] refetch orders:", e)
    }
  }, [user, authApiFetch])

  useDeliveryRealtime(refetchActiveOrders)

  const handleBusinessChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value
    
    // Validar y parsear el valor
    if (value === "" || value === null || value === undefined) {
      console.log("[handleBusinessChange] Valor vacío/null, estableciendo businessId a 0")
      setSelectedBusinessId(0)
      return
    }
    
    const parsedId = Number.parseInt(value, 10)
    
    // Validar que el parseo fue exitoso
    if (Number.isNaN(parsedId) || parsedId < 0) {
      console.warn("[handleBusinessChange] Valor inválido parseado:", value, "->", parsedId)
      setSelectedBusinessId(0)
      return
    }
    
    console.log("[handleBusinessChange] Business seleccionado:", parsedId)
    setSelectedBusinessId(parsedId)
  }

  const resolveBusinessPosition = async (business: Business): Promise<[number, number] | null> => {
    const resolved = await resolveMapPositionWithOptionalGeocode({
      address: business.address,
      latitude: business.latitude,
      longitude: business.longitude,
      apiKey: GEOAPIFY_API_KEY,
    })
    if (!resolved) return null
    await persistResolvedMapPositionIfNeeded(API_CONFIG.baseUrl, "business", business.id, resolved)
    return resolved.coords
  }

  const resolveDestinationPosition = async (order: Order): Promise<[number, number] | null> => {
    const resolved = await resolveMapPositionWithOptionalGeocode({
      address: order.destination_address,
      latitude: order.destination_latitude,
      longitude: order.destination_longitude,
      apiKey: GEOAPIFY_API_KEY,
    })
    if (!resolved) return null
    await persistResolvedMapPositionIfNeeded(API_CONFIG.baseUrl, "order", order.id, resolved)
    return resolved.coords
  }

  // Función para calcular distancia/tiempo de ruta usando Geoapify route planner
  const calculateRouteDistance = async (from: [number, number], to: [number, number]): Promise<{ distance: number; time: number } | null> => {
    try {
      const waypoints = `${from[0]},${from[1]}|${to[0]},${to[1]}`
      const url = `https://api.geoapify.com/v1/routing?waypoints=${waypoints}&mode=drive&apiKey=${GEOAPIFY_API_KEY}`
      
      const response = await fetch(url)
      
      if (!response.ok) {
        return null
      }
      
      const data = await response.json()

      if (data.features && data.features.length > 0) {
        const feature = data.features[0]
        const properties = feature.properties
        
        // distance en metros, time en segundos
        const distance = properties.distance || Infinity
        const time = properties.time || Infinity
        
        return { distance, time }
      }
      
      return null
    } catch (error) {
      console.error("Error calculando ruta:", error)
      return null
    }
  }

  // Función para asignar automáticamente pedidos a riders usando Geoapify route planner
  // Optimizada para considerar el punto de partida desde el último pedido entregado
  // y distribuir la carga equitativamente entre riders
  const handleAutoAssignOrders = async () => {
    if (!GEOAPIFY_API_KEY) {
      setError("NEXT_PUBLIC_GEOAPIFY_API_KEY no está configurada")
      return
    }

    try {
      setAssigningOrders(true)
      setError(null)

      // Obtener pedidos PENDING
      const pendingOrdersRes = await authApiFetch("/api/orders/pending")
      if (!pendingOrdersRes.ok) {
        throw new Error("Error al obtener pedidos pendientes")
      }
      const pendingOrders: Order[] = await pendingOrdersRes.json()

      if (pendingOrders.length === 0) {
        setError("No hay pedidos pendientes para asignar")
        setAssigningOrders(false)
        return
      }

      // Obtener riders disponibles
      const ridersRes = await authApiFetch("/api/riders/available")
      if (!ridersRes.ok) {
        throw new Error("Error al obtener riders disponibles")
      }
      const riders = await ridersRes.json()

      // Filtrar riders que tienen ubicación
      const ridersWithLocation = riders.filter((rider: any) => 
        rider.latitude !== null && rider.latitude !== undefined && 
        rider.longitude !== null && rider.longitude !== undefined
      )

      if (ridersWithLocation.length === 0) {
        setError("No hay riders disponibles con ubicación asignada")
        setAssigningOrders(false)
        return
      }

      // Obtener todos los pedidos activos para calcular la carga de cada rider
      const allOrdersRes = await authApiFetch("/api/orders")
      if (!allOrdersRes.ok) {
        throw new Error("Error al obtener pedidos")
      }
      const allOrders: Order[] = await allOrdersRes.json()
      const activeOrders = allOrders.filter((o: Order) => 
        o.status === "ASSIGNED" || o.status === "IN_TRAVEL"
      )

      // Obtener businesses para geocodificar sus direcciones
      const businessesMap = new Map<number, Business>()
      businesses.forEach(b => businessesMap.set(b.id, b))

      // Calcular carga actual de cada rider (cantidad de pedidos asignados)
      const riderLoad = new Map<number, number>()
      ridersWithLocation.forEach((rider: any) => {
        const assignedCount = activeOrders.filter((o: Order) => 
          o.rider?.id === rider.id
        ).length
        riderLoad.set(rider.id, assignedCount)
      })

      // Para cada rider, determinar su punto de partida optimizado
      // Si tiene pedidos IN_TRAVEL, usar el destino del más reciente
      // Si solo tiene ASSIGNED, usar el destino del más reciente (ya que primero va al negocio)
      // Si no tiene pedidos, usar su ubicación actual
      const getRiderStartPosition = async (riderId: number): Promise<[number, number] | null> => {
        const riderAssignedOrders = activeOrders
          .filter((o: Order) => o.rider?.id === riderId)
          .sort((a, b) => {
            // Ordenar por ID descendente (pedidos más recientes tienen IDs más altos)
            return b.id - a.id
          })

        // Priorizar pedidos IN_TRAVEL (en proceso de entrega)
        const inTravelOrder = riderAssignedOrders.find((o: Order) => o.status === "IN_TRAVEL")
        
        if (inTravelOrder) {
          // Usar el destino del pedido que está entregando
          const position = await resolveDestinationPosition(inTravelOrder)
          if (position) return position
        }

        // Si no hay IN_TRAVEL, usar el destino del pedido ASSIGNED más reciente
        const assignedOrder = riderAssignedOrders.find((o: Order) => o.status === "ASSIGNED")
        if (assignedOrder) {
          const position = await resolveDestinationPosition(assignedOrder)
          if (position) return position
        }

        // Si no tiene pedidos asignados, usar su ubicación actual
        const rider = ridersWithLocation.find((r: any) => r.id === riderId)
        if (rider) {
          return [rider.latitude, rider.longitude]
        }

        return null
      }

      // Asignar pedidos uno por uno considerando carga y distancia
      const assignments: Array<{ orderId: number; riderId: number }> = []

      for (const order of pendingOrders) {
        const business = businessesMap.get(order.business.id)
        if (!business) continue

        // Punto del negocio (coordenadas persistidas o geocoding)
        const businessPosition = await resolveBusinessPosition(business)
        if (!businessPosition) continue

        // Calcular score para cada rider (considerando distancia y carga)
        const riderScores = await Promise.all(
          ridersWithLocation.map(async (rider: any) => {
            const startPosition = await getRiderStartPosition(rider.id)
            if (!startPosition) return null

            const routeInfo = await calculateRouteDistance(startPosition, businessPosition)
            if (!routeInfo) return null

            const currentLoad = riderLoad.get(rider.id) || 0
            
            // Calcular score: distancia + penalización por carga
            // La penalización aumenta exponencialmente con la carga para evitar sobrecargar un rider
            const loadPenalty = currentLoad * 2000 // Penalización de 2km por pedido asignado
            const score = routeInfo.distance + loadPenalty

            return {
              riderId: rider.id,
              distance: routeInfo.distance,
              time: routeInfo.time,
              currentLoad,
              score,
            }
          })
        )

        // Filtrar nulos y encontrar el mejor rider (menor score)
        const validScores = riderScores.filter(s => s !== null) as Array<{
          riderId: number
          distance: number
          time: number
          currentLoad: number
          score: number
        }>

        if (validScores.length === 0) {
          console.warn(`No se pudo calcular ruta para el pedido ${order.id}`)
          continue
        }

        // Ordenar por score (menor es mejor)
        validScores.sort((a, b) => a.score - b.score)
        const bestRider = validScores[0]

        // Intentar asignar el pedido
        try {
          const assignRes = await authApiFetch(`/api/orders/${order.id}/assign/${bestRider.riderId}`, {
            method: "POST",
          })

          if (!assignRes.ok) {
            let errorMessage = `Error al asignar pedido ${order.id} a rider ${bestRider.riderId} (${assignRes.status})`
            try {
              const errorData = await assignRes.json()
              if (errorData.message) {
                errorMessage = `Pedido ${order.id}: ${errorData.message}`
              }
            } catch {
              const errorText = await assignRes.text()
              if (errorText) {
                errorMessage = `Pedido ${order.id}: ${errorText}`
              }
            }
            console.warn(errorMessage)
          } else {
            // Actualizar la carga del rider en nuestra estructura local
            const newLoad = (riderLoad.get(bestRider.riderId) || 0) + 1
            riderLoad.set(bestRider.riderId, newLoad)
            assignments.push({ orderId: order.id, riderId: bestRider.riderId })
            console.log(`✓ Pedido ${order.id} asignado a rider ${bestRider.riderId} (carga: ${newLoad}, distancia: ${Math.round(bestRider.distance / 1000)}km)`)
          }
        } catch (err) {
          console.error(`Error al asignar pedido ${order.id}:`, err)
        }
      }

      // Recargar pedidos
      const ordersRes = await authApiFetch("/api/orders")
      if (ordersRes.ok) {
        const ordersData = await ordersRes.json()
        const activeOrdersData = Array.isArray(ordersData) 
          ? ordersData.filter((o: Order) => 
              o.status === "PENDING" || o.status === "ASSIGNED" || o.status === "IN_TRAVEL"
            )
          : []
        setActiveOrders(activeOrdersData)
      }

      // Esperar un momento para que se procesen las actualizaciones del backend
      await new Promise(resolve => setTimeout(resolve, 500))
      
      // Forzar actualización del mapa
      setMapRefreshKey(prev => prev + 1)

      if (assignments.length > 0) {
        console.log(`✓ Total de ${assignments.length} pedidos asignados`)
      }

    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al asignar pedidos automáticamente")
      console.error("[AutoAssign] Error:", err)
    } finally {
      setAssigningOrders(false)
    }
  }

  const handleSignOut = async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
  }

  const getStatusBadgeColor = (status: OrderStatus) => {
    switch (status) {
      case "PENDING":
        return "bg-yellow-400/20 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300 border border-yellow-300/50"
      case "ASSIGNED":
        return "bg-blue-400/20 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border border-blue-300/50"
      case "IN_TRAVEL":
        return "bg-green-400/20 text-green-700 dark:bg-green-500/20 dark:text-green-300 border border-green-300/50"
      default:
        return "bg-gray-400/20 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300 border border-gray-300/50"
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
    }).format(amount)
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
          <header className="sticky top-0 z-1100 border-b border-border/60 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary shadow-md">
                  <Truck className="h-5 w-5 text-primary-foreground" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">DeliveryPool</p>
                  <p className="truncate text-xs text-muted-foreground">Alta de comercio</p>
                </div>
              </div>
              <UserAccountMenu email={user.email} onSignOut={handleSignOut} />
            </div>
          </header>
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
                  const d: Business[] = await r.json()
                  setBusinesses(d)
                  if (d.length > 0) {
                    setSelectedBusinessId(d[0].id)
                    const ordersRes = await authApiFetch("/api/orders")
                    if (ordersRes.ok) {
                      const ordersData = await ordersRes.json()
                      const activeOrdersData = Array.isArray(ordersData)
                        ? ordersData.filter(
                            (o: Order) =>
                              o.status === "PENDING" || o.status === "ASSIGNED" || o.status === "IN_TRAVEL"
                          )
                        : []
                      setActiveOrders(activeOrdersData)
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
      <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
        <header className="sticky top-0 z-1100 border-b border-border/60 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 shadow-sm shadow-black/5">
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <div className="flex min-h-14 items-center justify-between gap-4 py-2">
              <Link
                href="/"
                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none ring-offset-background transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary shadow-md">
                  <Truck className="h-5 w-5 text-primary-foreground" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                    DeliveryPool
                  </p>
                  {businesses.length === 1 ? (
                    <p className="truncate text-xs font-medium text-muted-foreground sm:text-sm">
                      {businesses[0].name}
                    </p>
                  ) : (
                    <>
                      <p className="truncate text-[11px] text-muted-foreground">
                        Varios comercios en esta cuenta (solo pruebas)
                      </p>
                      <select
                        id="business-selector"
                        value={selectedBusinessId || ""}
                        onChange={handleBusinessChange}
                        aria-label="Comercio"
                        className="mt-1 h-8 max-w-full rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs"
                      >
                        <option value="">Elegí comercio…</option>
                        {businesses.map((business) => (
                          <option key={business.id} value={business.id}>
                            {business.name}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
              </Link>

              <nav className="flex shrink-0 items-center gap-1 sm:gap-2">
                <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground" asChild>
                  <Link href="/pools">
                    <Users className="h-4 w-4 shrink-0" />
                    Pools
                  </Link>
                </Button>
                <UserAccountMenu
                  email={user.email}
                  commerceName={
                    businesses.length === 1
                      ? businesses[0].name
                      : businesses.find((b) => b.id === selectedBusinessId)?.name
                  }
                  onSignOut={handleSignOut}
                />
              </nav>
            </div>

            <div className="flex justify-end border-t border-border/40 py-2">
              <Button
                onClick={handleAutoAssignOrders}
                disabled={assigningOrders || loading}
                className="flex w-full shrink-0 items-center justify-center gap-2 sm:w-auto"
              >
                {assigningOrders ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Asignando…
                  </>
                ) : (
                  <>
                    <Route className="h-4 w-4 shrink-0" />
                    Asignar pedidos
                  </>
                )}
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 pb-10 pt-6 md:px-8">
        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-lg flex items-start gap-3 backdrop-blur-sm">
            <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Error</p>
              <p className="text-sm">{error}</p>
            </div>
          </div>
        )}

        {/* Main Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Form */}
          <div className="lg:col-span-1">
            {selectedBusinessId > 0 ? (
              <CreateOrderForm
                selectedBusinessId={selectedBusinessId}
                onError={setError}
                apiBaseUrl={API_CONFIG.baseUrl}
                geoapifyApiKey={GEOAPIFY_API_KEY}
                onSuccess={() => {
                  // Actualizar el mapa si está abierto
                  if (activeTab === "map") {
                    setMapRefreshKey(prev => prev + 1)
                  }
                }}
              />
            ) : (
              <Card className="p-6 border-2 border-primary/20 shadow-xl bg-card">
                <div className="text-center py-8">
                  <p className="text-muted-foreground text-lg">
                    {businesses.length > 1
                      ? "Elegí un comercio en la barra superior (cuenta de prueba)."
                      : "No hay datos del comercio. Probá recargar la página."}
                  </p>
                </div>
              </Card>
            )}
          </div>

          {/* Right Column: Tabs (Pedidos Activos / Mapa) */}
          <div className="lg:col-span-2">
            <Card className="p-6 border-2 border-secondary/20 shadow-xl bg-card">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="mb-6">
                  <TabsTrigger value="orders" className="flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    Pedidos Activos
                  </TabsTrigger>
                  <TabsTrigger value="map" className="flex items-center gap-2">
                    <MapIcon className="h-4 w-4" />
                    Mapa
                  </TabsTrigger>
                </TabsList>

                {/* Tab: Pedidos Activos */}
                <TabsContent value="orders" className="mt-0">
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-foreground">Pedidos Activos</h2>
                    <div className="h-1 w-16 bg-gradient-to-r from-secondary to-primary rounded-full mt-2"></div>
                  </div>

                  {selectedBusinessId === 0 ? (
                    <div className="text-center py-12">
                      <p className="text-muted-foreground text-lg">
                        {businesses.length > 1
                          ? "Elegí un comercio en la barra superior para ver los pedidos."
                          : "No hay datos del comercio para mostrar pedidos."}
                      </p>
                    </div>
                  ) : activeOrdersFiltered.length === 0 ? (
                    <div className="text-center py-12">
                      <p className="text-muted-foreground text-lg">No hay pedidos activos para este comercio</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {activeOrdersFiltered.map((order) => (
                        <div
                          key={order.id}
                          className="border-2 border-muted/60 rounded-lg p-4 hover:border-primary/50 hover:bg-muted/30 transition-all shadow-md hover:shadow-lg"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <h3 className="font-bold text-foreground text-lg truncate">{order.description}</h3>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground mt-2">
                                <MapPin className="h-4 w-4 text-accent" />
                                <p>{order.destination_address}</p>
                              </div>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                                <Store className="h-4 w-4 text-primary" />
                                <p>{order.business.name}</p>
                              </div>
                              {order.client_phone && (
                                <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                                  <Phone className="h-4 w-4 text-blue-500" />
                                  <p>{order.client_phone}</p>
                                </div>
                              )}
                              {order.payment_method && (
                                <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                                  <CreditCard className="h-4 w-4 text-green-500" />
                                  <p className="font-semibold">{order.payment_method}</p>
                                </div>
                              )}
                              {order.estimated_ready_time && (
                                <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                                  <Clock className="h-4 w-4 text-orange-500" />
                                  <p>
                                    Listo estimado: {new Date(order.estimated_ready_time).toLocaleString('es-AR', {
                                      year: 'numeric',
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })}
                                  </p>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col sm:items-end gap-3">
                              <span
                                className={`inline-block px-4 py-2 rounded-full text-xs font-bold shadow-md transition-all ${getStatusBadgeColor(
                                  order.status,
                                )}`}
                              >
                                {order.status}
                              </span>
                              <p className="font-bold text-lg text-primary">
                                {formatCurrency(order.amount)}
                              </p>
                            </div>
                          </div>

                          {order.notes && (
                            <p className="text-xs text-muted-foreground mt-3 pt-3 border-t-2 border-muted/40">
                              <span className="font-bold">Notas:</span> {order.notes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                {/* Tab: Mapa */}
                <TabsContent value="map" className="mt-0">
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-foreground">Mapa de Pedidos</h2>
                    <div className="h-1 w-16 bg-gradient-to-r from-secondary to-primary rounded-full mt-2"></div>
                  </div>
                  <MapView apiBaseUrl={API_CONFIG.baseUrl} selectedBusinessId={selectedBusinessId} refreshKey={mapRefreshKey} />
                </TabsContent>
              </Tabs>
            </Card>
          </div>
        </div>
      </main>
      </div>
    </GeoapifyContext>
  )
}
