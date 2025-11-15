"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import { AlertCircle, Send, Truck, MapPin, Store, Calendar, User, Package, ArrowLeft, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { PedidoMap } from "@/components/pedido-map"
import { AddressAutocomplete } from "@/components/address-autocomplete"

// Type definitions
interface Comercio {
  id: number
  nombre: string
  direccion: string
}

type PedidoEstado = "PENDIENTE" | "ASIGNADO" | "EN_CAMINO" | "ENTREGADO" | "CANCELADO"

interface Pedido {
  id: number
  descripcion: string
  direccionDestino: string
  estado: PedidoEstado
  comercio: Comercio
  repartidor: { id: number; nombre: string; apellido: string } | null
  monto: number
  fechaCreacion: string
  notas: string | null
}

interface NuevoPedidoRequest {
  descripcion: string
  direccionDestino: string
  monto: number
  notas: string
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

// Obtener la API key de Stadia Maps desde variables de entorno (opcional)
const STADIA_MAPS_API_KEY = process.env.NEXT_PUBLIC_STADIA_MAPS_API_KEY || ""

export default function DeliveryPoolPanel() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [comercios, setComercios] = useState<Comercio[]>([])
  const [pedidosActivos, setPedidosActivos] = useState<Pedido[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [selectedComercioId, setSelectedComercioId] = useState<number>(0)
  const [selectedPedido, setSelectedPedido] = useState<Pedido | null>(null)
  const stompClientRef = useRef<any>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Obtener el ID del pedido de la URL
  const pedidoIdFromUrl = searchParams.get("pedido")

  // Filtrar pedidos activos por el comercio seleccionado
  const pedidosActivosFiltrados = selectedComercioId > 0
    ? pedidosActivos.filter((pedido) => pedido.comercio.id === selectedComercioId)
    : []

  // Form state
  const [formData, setFormData] = useState<NuevoPedidoRequest>({
    descripcion: "",
    direccionDestino: "",
    monto: 0,
    notas: "",
  })

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setLoading(true)
        setError(null)

        // Fetch comercios
        const comerciosRes = await fetch(`${API_CONFIG.baseUrl}/api/comercios`)
        if (!comerciosRes.ok) throw new Error("Error fetching comercios")
        const comerciosData = await comerciosRes.json()
        setComercios(comerciosData)

        // Fetch pedidos
        const pedidosRes = await fetch(`${API_CONFIG.baseUrl}/api/pedidos`)
        if (!pedidosRes.ok) throw new Error("Error fetching pedidos")
        const pedidosData = await pedidosRes.json()

        // Filter only active pedidos
        const pedidosFiltrados = pedidosData.filter(
          (p: Pedido) => p.estado === "PENDIENTE" || p.estado === "ASIGNADO" || p.estado === "EN_CAMINO",
        )
        setPedidosActivos(pedidosFiltrados)

        // Set default comercio
        if (comerciosData.length > 0) {
          const defaultComercioId = comerciosData[0].id
          console.log("Estableciendo comercio por defecto:", defaultComercioId)
          setSelectedComercioId(defaultComercioId)
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error loading data")
        console.error("[v0] Initial data fetch error:", err)
      } finally {
        setLoading(false)
      }
    }

    fetchInitialData()
  }, [])

  // Sincronizar el pedido seleccionado con la URL
  useEffect(() => {
    if (pedidoIdFromUrl) {
      const pedidoId = Number.parseInt(pedidoIdFromUrl, 10)
      if (!isNaN(pedidoId)) {
        // Buscar el pedido en la lista activa
        const pedido = pedidosActivos.find((p) => p.id === pedidoId)
        if (pedido) {
          setSelectedPedido(pedido)
        } else {
          // Si no está en la lista activa, intentar obtenerlo directamente
          const fetchPedido = async () => {
            try {
              const response = await fetch(`${API_CONFIG.baseUrl}/api/pedidos/${pedidoId}`)
              if (response.ok) {
                const pedidoData = await response.json()
                setSelectedPedido(pedidoData)
              } else {
                // Si no se encuentra, limpiar la URL
                router.replace(pathname)
              }
            } catch (err) {
              console.error("Error fetching pedido:", err)
              router.replace(pathname)
            }
          }
          fetchPedido()
        }
      }
    } else {
      // Si no hay pedido en la URL, limpiar la selección
      setSelectedPedido(null)
    }
  }, [pedidoIdFromUrl, pedidosActivos, router, pathname])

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
            const pedido: Pedido = JSON.parse(message.body)

            setPedidosActivos((prev) => {
              const isActive =
                pedido.estado === "PENDIENTE" || pedido.estado === "ASIGNADO" || pedido.estado === "EN_CAMINO"

              if (!isActive) {
                return prev.filter((p) => p.id !== pedido.id)
              }

              const exists = prev.find((p) => p.id === pedido.id)
              if (exists) {
                return prev.map((p) => (p.id === pedido.id ? pedido : p))
              }

              return [pedido, ...prev]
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

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target

    setFormData((prev) => ({
      ...prev,
      [name]:
        name === "monto"
          ? Number.parseFloat(value) || 0
          : name === "notas"
            ? value || ""
            : value,
    }))
  }

  const handleComercioChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value
    const comercioId = value === "" ? 0 : Number.parseInt(value, 10)
    console.log("Comercio seleccionado:", comercioId)
    setSelectedComercioId(comercioId)
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (!selectedComercioId || selectedComercioId === 0 || !formData.descripcion || !formData.direccionDestino) {
      setError("Por favor selecciona un comercio y completa todos los campos requeridos")
      return
    }

    try {
      setSubmitting(true)
      setError(null)

      const response = await fetch(`${API_CONFIG.baseUrl}/api/pedidos`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          descripcion: formData.descripcion,
          direccionDestino: formData.direccionDestino,
          comercioId: selectedComercioId,
          monto: formData.monto,
          notas: formData.notas && formData.notas.trim() !== "" ? formData.notas : null,
        }),
      })

      console.log("Enviando pedido con comercioId:", selectedComercioId)

      if (!response.ok) {
        const errorText = await response.text()
        console.error("Error response:", errorText)
        throw new Error(`Error creating pedido: ${response.status} - ${errorText}`)
      }

      // Reset form (mantener el comercio seleccionado)
      setFormData({
        descripcion: "",
        direccionDestino: "",
        monto: 0,
        notas: "",
      })
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al crear el pedido")
      console.error("[v0] Submit error:", err)
    } finally {
      setSubmitting(false)
    }
  }

  const getEstadoBadgeColor = (estado: PedidoEstado) => {
    switch (estado) {
      case "PENDIENTE":
        return "bg-yellow-400/20 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300 border border-yellow-300/50"
      case "ASIGNADO":
        return "bg-blue-400/20 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border border-blue-300/50"
      case "EN_CAMINO":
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

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString("es-AR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const handlePedidoClick = (pedido: Pedido) => {
    // Actualizar la URL con el ID del pedido
    const params = new URLSearchParams(searchParams.toString())
    params.set("pedido", pedido.id.toString())
    router.push(`?${params.toString()}`, { scroll: false })
  }

  const handleBackToList = () => {
    // Usar router.back() para mantener el historial del navegador
    router.back()
  }

  const handleCancelarPedido = async () => {
    if (!selectedPedido) return

    // Confirmar cancelación
    if (!confirm(`¿Estás seguro de que deseas cancelar el pedido #${selectedPedido.id}?`)) {
      return
    }

    try {
      setError(null)
      
      const response = await fetch(`${API_CONFIG.baseUrl}/api/pedidos/${selectedPedido.id}/estado`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          estado: "CANCELADO",
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Error al cancelar el pedido: ${response.status} - ${errorText}`)
      }

      // Actualizar la lista de pedidos (el pedido cancelado se eliminará automáticamente del filtro)
      const pedidosRes = await fetch(`${API_CONFIG.baseUrl}/api/pedidos`)
      if (pedidosRes.ok) {
        const pedidosData = await pedidosRes.json()
        const pedidosFiltrados = pedidosData.filter(
          (p: Pedido) => p.estado === "PENDIENTE" || p.estado === "ASIGNADO" || p.estado === "EN_CAMINO",
        )
        setPedidosActivos(pedidosFiltrados)
      }

      // Volver a la lista limpiando la URL
      router.replace(pathname)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cancelar el pedido")
      console.error("[v0] Cancel pedido error:", err)
    }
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

  // Vista de detalles del pedido
  if (pedidoIdFromUrl && selectedPedido) {
    return (
      <main className="min-h-screen bg-background p-4 md:p-8">
        <div className="max-w-4xl mx-auto">
          {/* Header con botón de volver */}
          <div className="mb-6">
            <Button
              onClick={handleBackToList}
              variant="ghost"
              className="mb-4 flex items-center gap-2 text-primary hover:text-primary/80"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver a la lista
            </Button>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-primary rounded-lg shadow-lg">
                <Package className="h-8 w-8 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-4xl font-bold text-primary">
                  Pedido #{selectedPedido.id}
                </h1>
                <p className="text-muted-foreground font-medium">Detalles del pedido</p>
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

          {/* Contenido de detalles */}
          <div className="space-y-6">
            {/* Estado */}
            <Card className="p-6 border-2 border-primary/20 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground text-lg">Estado:</span>
                <span
                  className={`inline-block px-4 py-2 rounded-full text-xs font-bold shadow-md ${getEstadoBadgeColor(
                    selectedPedido.estado,
                  )}`}
                >
                  {selectedPedido.estado}
                </span>
              </div>
            </Card>

            {/* Descripción */}
            <Card className="p-6 border-2 border-primary/20 shadow-xl">
              <h3 className="font-bold text-foreground text-lg flex items-center gap-2 mb-4">
                <Package className="h-5 w-5 text-primary" />
                Descripción
              </h3>
              <p className="text-foreground bg-muted/20 p-4 rounded-lg">
                {selectedPedido.descripcion}
              </p>
            </Card>

            {/* Información del Comercio */}
            <Card className="p-6 border-2 border-primary/20 shadow-xl">
              <h3 className="font-bold text-foreground text-lg flex items-center gap-2 mb-4">
                <Store className="h-5 w-5 text-primary" />
                Comercio
              </h3>
              <div className="bg-muted/20 p-4 rounded-lg space-y-2">
                <p className="text-foreground font-semibold text-lg">{selectedPedido.comercio.nombre}</p>
                <p className="text-muted-foreground text-sm flex items-center gap-2">
                  <MapPin className="h-4 w-4" />
                  {selectedPedido.comercio.direccion}
                </p>
              </div>
            </Card>

            {/* Dirección de Destino */}
            <Card className="p-6 border-2 border-accent/20 shadow-xl">
              <h3 className="font-bold text-foreground text-lg flex items-center gap-2 mb-4">
                <MapPin className="h-5 w-5 text-accent" />
                Dirección de Destino
              </h3>
              <p className="text-foreground bg-muted/20 p-4 rounded-lg">
                {selectedPedido.direccionDestino}
              </p>
            </Card>

            {/* Mapa con Stadia Maps */}
            <PedidoMap address={selectedPedido.direccionDestino} apiKey={STADIA_MAPS_API_KEY} />

            {/* Repartidor */}
            {selectedPedido.repartidor && (
              <Card className="p-6 border-2 border-secondary/20 shadow-xl">
                <h3 className="font-bold text-foreground text-lg flex items-center gap-2 mb-4">
                  <User className="h-5 w-5 text-secondary" />
                  Repartidor Asignado
                </h3>
                <p className="text-foreground bg-muted/20 p-4 rounded-lg text-lg">
                  {selectedPedido.repartidor.nombre} {selectedPedido.repartidor.apellido}
                </p>
              </Card>
            )}

            {/* Monto */}
            <Card className="p-6 border-2 border-primary/20 shadow-xl">
              <h3 className="font-bold text-foreground text-lg mb-4">Monto</h3>
              <p className="text-3xl font-bold text-primary bg-muted/20 p-4 rounded-lg text-center">
                {formatCurrency(selectedPedido.monto)}
              </p>
            </Card>

            {/* Fecha de Creación */}
            <Card className="p-6 border-2 border-muted/20 shadow-xl">
              <h3 className="font-bold text-foreground text-lg flex items-center gap-2 mb-4">
                <Calendar className="h-5 w-5 text-muted-foreground" />
                Fecha de Creación
              </h3>
              <p className="text-muted-foreground bg-muted/20 p-4 rounded-lg">
                {formatDate(selectedPedido.fechaCreacion)}
              </p>
            </Card>

            {/* Notas */}
            {selectedPedido.notas && (
              <Card className="p-6 border-2 border-muted/20 shadow-xl">
                <h3 className="font-bold text-foreground text-lg mb-4">Notas</h3>
                <p className="text-foreground bg-muted/20 p-4 rounded-lg">
                  {selectedPedido.notas}
                </p>
              </Card>
            )}

            {/* Botón de Cancelar - Solo si no está cancelado ni entregado */}
            {selectedPedido.estado !== "CANCELADO" && selectedPedido.estado !== "ENTREGADO" && (
              <Card className="p-6 border-2 border-destructive/20 shadow-xl">
                <div className="flex flex-col gap-4">
                  <div>
                    <h3 className="font-bold text-foreground text-lg mb-2">Acciones</h3>
                    <p className="text-muted-foreground text-sm">
                      Puedes cancelar este pedido si ya no es necesario.
                    </p>
                  </div>
                  <Button
                    onClick={handleCancelarPedido}
                    variant="destructive"
                    className="w-full sm:w-auto flex items-center gap-2"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancelar Pedido
                  </Button>
                </div>
              </Card>
            )}
          </div>
        </div>
      </main>
    )
  }

  // Vista de lista (vista principal)
  return (
    <main className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-primary rounded-lg shadow-lg">
                <Truck className="h-8 w-8 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-4xl font-bold text-primary">
                  DeliveryPool
                </h1>
                <p className="text-muted-foreground font-medium">Panel de Gestión de Pedidos</p>
              </div>
            </div>
            
            {/* Selector de Comercio */}
            <div className="flex items-center gap-2">
              <label htmlFor="comercio-selector" className="text-sm font-semibold text-foreground whitespace-nowrap">
                Comercio:
              </label>
              <select
                id="comercio-selector"
                value={selectedComercioId || ""}
                onChange={handleComercioChange}
                className="px-4 py-2 border-2 border-primary/30 rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all min-w-[200px]"
                disabled={comercios.length === 0}
              >
                {comercios.length === 0 ? (
                  <option value="">Cargando...</option>
                ) : (
                  <>
                    <option value="">Seleccionar comercio...</option>
                    {comercios.map((comercio) => (
                      <option key={comercio.id} value={comercio.id}>
                        {comercio.nombre}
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
            <Card className="p-6 border-2 border-primary/20 shadow-xl bg-card hover:shadow-2xl transition-shadow">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-foreground">Cargar Nuevo</h2>
                <div className="h-1 w-16 bg-primary rounded-full mt-2"></div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Descripción */}
                <div>
                  <label htmlFor="descripcion" className="block text-sm font-bold text-foreground mb-2">
                    Descripción *
                  </label>
                  <textarea
                    id="descripcion"
                    name="descripcion"
                    value={formData.descripcion}
                    onChange={handleInputChange}
                    required
                    rows={3}
                    placeholder="Describe el pedido..."
                    className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  />
                </div>

                {/* Dirección */}
                <div>
                  <label htmlFor="direccionDestino" className="block text-sm font-bold text-foreground mb-2">
                    Dirección de Destino *
                  </label>
                  <AddressAutocomplete
                    value={formData.direccionDestino}
                    onChange={(value) => {
                      setFormData((prev) => ({
                        ...prev,
                        direccionDestino: value,
                      }))
                    }}
                    onSelect={(address) => {
                      setFormData((prev) => ({
                        ...prev,
                        direccionDestino: address,
                      }))
                    }}
                    placeholder="Buscar dirección..."
                    comercioAddress={
                      selectedComercioId > 0
                        ? comercios.find((c) => c.id === selectedComercioId)?.direccion
                        : undefined
                    }
                    required
                    className="border-2 border-primary/30 focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>

                {/* Monto */}
                <div>
                  <label htmlFor="monto" className="block text-sm font-bold text-foreground mb-2">
                    Monto *
                  </label>
                  <Input
                    id="monto"
                    name="monto"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.monto}
                    onChange={handleInputChange}
                    required
                    placeholder="0.00"
                    className="border-2 border-primary/30 focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>

                {/* Notas */}
                <div>
                  <label htmlFor="notas" className="block text-sm font-bold text-foreground mb-2">
                    Notas
                  </label>
                  <textarea
                    id="notas"
                    name="notas"
                    value={formData.notas}
                    onChange={handleInputChange}
                    rows={2}
                    placeholder="Notas adicionales (opcional)..."
                    className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  />
                </div>

                {/* Submit Button */}
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-6 bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-lg shadow-lg hover:shadow-xl transition-all"
                >
                  {submitting ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-current border-t-transparent mr-2"></div>
                      Cargando...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 mr-2" />
                      Cargar Pedido
                    </>
                  )}
                </Button>
              </form>
            </Card>
          </div>

          {/* Right Column: Active Orders List */}
          <div className="lg:col-span-2">
            <Card className="p-6 border-2 border-secondary/20 shadow-xl bg-card">
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-foreground">Pedidos Activos</h2>
                <div className="h-1 w-16 bg-secondary rounded-full mt-2"></div>
              </div>

              {selectedComercioId === 0 ? (
                <div className="text-center py-12">
                  <p className="text-muted-foreground text-lg">Selecciona un comercio para ver sus pedidos activos</p>
                </div>
              ) : pedidosActivosFiltrados.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-muted-foreground text-lg">No hay pedidos activos para este comercio</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pedidosActivosFiltrados.map((pedido) => (
                    <div
                      key={pedido.id}
                      onClick={() => handlePedidoClick(pedido)}
                      className="border-2 border-muted/60 rounded-lg p-4 hover:border-primary/50 hover:bg-muted/30 transition-all shadow-md hover:shadow-lg cursor-pointer"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-foreground text-lg truncate">{pedido.descripcion}</h3>
                          <div className="flex items-center gap-2 text-sm text-muted-foreground mt-2">
                            <MapPin className="h-4 w-4 text-accent" />
                            <p>{pedido.direccionDestino}</p>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                            <Store className="h-4 w-4 text-primary" />
                            <p>{pedido.comercio.nombre}</p>
                          </div>
                          {pedido.repartidor && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                              <User className="h-4 w-4 text-green-600" />
                              <p className="text-green-700 font-medium">
                                {pedido.repartidor.nombre} {pedido.repartidor.apellido}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col sm:items-end gap-3">
                          <span
                            className={`inline-block px-4 py-2 rounded-full text-xs font-bold shadow-md transition-all ${getEstadoBadgeColor(
                              pedido.estado,
                            )}`}
                          >
                            {pedido.estado}
                          </span>
                          <p className="font-bold text-lg text-primary">
                            {formatCurrency(pedido.monto)}
                          </p>
                        </div>
                      </div>

                      {pedido.notas && (
                        <p className="text-xs text-muted-foreground mt-3 pt-3 border-t-2 border-muted/40">
                          <span className="font-bold">Notas:</span> {pedido.notas}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </main>
  )
}
