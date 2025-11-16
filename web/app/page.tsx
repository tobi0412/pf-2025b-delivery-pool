"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import { AlertCircle, Truck, MapPin, Store, Package, Map as MapIcon, Phone, Clock, CreditCard } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { GeoapifyContext } from "@geoapify/react-geocoder-autocomplete"
import "@geoapify/geocoder-autocomplete/styles/minimal.css"
import { CreateOrderForm } from "@/components/CreateOrderForm"
import { MapView } from "@/components/MapView"

// Type definitions - consistent with backend
interface Business {
  id: number
  name: string
  address: string
}

type OrderStatus = "PENDING" | "ASSIGNED" | "IN_TRAVEL" | "DELIVERED" | "CANCELLED"

interface Order {
  id: number
  description: string
  destination_address: string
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
      ? (window as any).__DELIVERY_API_BASE_URL || "http://localhost:8080"
      : "http://localhost:8080",
  wsUrl:
    typeof window !== "undefined"
      ? (window as any).__DELIVERY_WS_URL || "ws://localhost:8080/ws"
      : "ws://localhost:8080/ws",
}

// Geoapify API Key - puede configurarse mediante variable de entorno
const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

export default function DeliveryPoolPanel() {
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [activeOrders, setActiveOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedBusinessId, setSelectedBusinessId] = useState<number>(0)
  const stompClientRef = useRef<any>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Filter active orders by selected business
  const activeOrdersFiltered = selectedBusinessId > 0
    ? activeOrders.filter((order) => order.business.id === selectedBusinessId)
    : []

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setLoading(true)
        setError(null)

        // Fetch businesses
        console.log("Fetching from:", `${API_CONFIG.baseUrl}/api/businesses`)
        const businessesRes = await fetch(`${API_CONFIG.baseUrl}/api/businesses`)
        if (!businessesRes.ok) {
          const errorText = await businessesRes.text()
          console.error("Error response:", errorText)
          throw new Error(`Error fetching businesses: ${businessesRes.status} - ${errorText}`)
        }
        const businessesData = await businessesRes.json()
        setBusinesses(businessesData)

        // Fetch orders
        const ordersRes = await fetch(`${API_CONFIG.baseUrl}/api/orders`)
        if (!ordersRes.ok) throw new Error("Error fetching orders")
        const ordersData = await ordersRes.json()
        
        // Filter only active orders
        const activeOrdersData = Array.isArray(ordersData) 
          ? ordersData.filter((o: Order) => 
              o.status === "PENDING" || o.status === "ASSIGNED" || o.status === "IN_TRAVEL"
            )
          : []
        setActiveOrders(activeOrdersData)

        // Set default business
        if (businessesData.length > 0) {
          const defaultBusinessId = businessesData[0].id
          console.log("Setting default business:", defaultBusinessId)
          setSelectedBusinessId(defaultBusinessId)
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Error loading data"
        console.error("[v0] Initial data fetch error:", err)
        console.error("Error details:", {
          message: errorMessage,
          type: err?.constructor?.name,
          stack: err instanceof Error ? err.stack : undefined
        })
        setError(errorMessage)
      } finally {
        setLoading(false)
      }
    }

    fetchInitialData()
  }, [])

  useEffect(() => {
    const connectWebSocket = async () => {
      try {
        const { Client } = await import("@stomp/stompjs")
        const SockJS = (await import("sockjs-client")).default

        // Convert WebSocket URL to HTTP/HTTPS for SockJS
        const sockJsUrl = API_CONFIG.wsUrl.replace(/^ws:/, "http:").replace(/^wss:/, "https:")

        const client = new Client({
          webSocketFactory: () => new SockJS(sockJsUrl),
          connectHeaders: {},
          debug: (str) => console.log("[v0] STOMP:", str),
          reconnectDelay: 5000,
          heartbeatIncoming: 4000,
          heartbeatOutgoing: 4000,
        })

        client.onConnect = () => {
          console.log("[v0] Connected to WebSocket")
          client.subscribe("/topic/pedidos", (message) => {
            const orderData: Order = JSON.parse(message.body)

            setActiveOrders((prev) => {
              const isActive =
                orderData.status === "PENDING" || orderData.status === "ASSIGNED" || orderData.status === "IN_TRAVEL"

              if (!isActive) {
                return prev.filter((o) => o.id !== orderData.id)
              }

              const exists = prev.find((o) => o.id === orderData.id)
              if (exists) {
                return prev.map((o) => (o.id === orderData.id ? orderData : o))
              }

              return [orderData, ...prev]
            })
          })
        }

        client.onStompError = (frame) => {
          console.error("[v0] STOMP Error:", frame)
          setError("Error de conexión con WebSocket")
        }

        client.activate()
        stompClientRef.current = client
      } catch (err) {
        console.error("[v0] WebSocket connection error:", err)
        setError("No se pudo conectar al servicio de actualizaciones en tiempo real")

        reconnectTimeoutRef.current = setTimeout(connectWebSocket, 5000)
      }
    }

    connectWebSocket()

    return () => {
      if (stompClientRef.current) {
        stompClientRef.current.deactivate()
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current)
      }
    }
  }, [])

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

  return (
    <GeoapifyContext apiKey={GEOAPIFY_API_KEY}>
      <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8">
        <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-primary rounded-lg shadow-lg">
                <Truck className="h-8 w-8 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                  DeliveryPool
                </h1>
                <p className="text-muted-foreground font-medium">Panel de Gestión de Pedidos</p>
              </div>
            </div>
            
            {/* Business Selector */}
            <div className="flex items-center gap-2">
              <label htmlFor="business-selector" className="text-sm font-semibold text-foreground whitespace-nowrap">
                Comercio:
              </label>
              <select
                id="business-selector"
                value={selectedBusinessId || ""}
                onChange={handleBusinessChange}
                className="px-4 py-2 border-2 border-primary/30 rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all min-w-[200px]"
                disabled={businesses.length === 0}
              >
                {businesses.length === 0 ? (
                  <option value="">Cargando...</option>
                ) : (
                  <>
                    <option value="">Seleccionar comercio...</option>
                    {businesses.map((business) => (
                      <option key={business.id} value={business.id}>
                        {business.name}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
          </div>
        </div>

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
              />
            ) : (
              <Card className="p-6 border-2 border-primary/20 shadow-xl bg-card">
                <div className="text-center py-8">
                  <p className="text-muted-foreground text-lg">
                    Por favor selecciona un comercio para crear un pedido
                  </p>
                </div>
              </Card>
            )}
          </div>

          {/* Right Column: Tabs (Pedidos Activos / Mapa) */}
          <div className="lg:col-span-2">
            <Card className="p-6 border-2 border-secondary/20 shadow-xl bg-card">
              <Tabs defaultValue="orders" className="w-full">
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
                      <p className="text-muted-foreground text-lg">Selecciona un comercio para ver sus pedidos activos</p>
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
                  <MapView apiBaseUrl={API_CONFIG.baseUrl} selectedBusinessId={selectedBusinessId} />
                </TabsContent>
              </Tabs>
            </Card>
          </div>
        </div>
      </div>
    </main>
    </GeoapifyContext>
  )
}
