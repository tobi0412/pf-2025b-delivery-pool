"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Bike, Plus, RefreshCw, CheckCircle2, XCircle, MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { CommerceAppScreen } from "@/components/CommerceAppScreen"
import WhatsAppContactButton from "@/components/WhatsAppContactButton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiFetch } from "@/lib/api-client"

const API_CONFIG = {
  baseUrl:
    typeof window !== "undefined"
      ? (window as any).__DELIVERY_API_BASE_URL || "http://localhost:8080"
      : "http://localhost:8080",
}

type VehicleType = "BIKE" | "MOTORCYCLE" | "CAR"

interface Rider {
  id: number
  first_name: string
  surname: string
  email: string
  phone: string
  identification: string
  type: VehicleType
  license_plate: string
  on_shift?: boolean
  active: boolean
  latitude?: number | null
  longitude?: number | null
}

const getVehicleIcon = (type: VehicleType) => {
  switch (type) {
    case "BIKE":
      return "🚲"
    case "MOTORCYCLE":
      return "🏍️"
    case "CAR":
      return "🚗"
    default:
      return "🚴"
  }
}

const getVehicleLabel = (type: VehicleType) => {
  switch (type) {
    case "BIKE":
      return "Bicicleta"
    case "MOTORCYCLE":
      return "Moto"
    case "CAR":
      return "Auto"
    default:
      return type
  }
}

export default function RidersPage() {
  const [riders, setRiders] = useState<Rider[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedRider, setSelectedRider] = useState<Rider | null>(null)
  const [locationDialogOpen, setLocationDialogOpen] = useState(false)
  const [locationForm, setLocationForm] = useState({ latitude: "", longitude: "" })
  const [updatingLocation, setUpdatingLocation] = useState(false)
  const router = useRouter()

  const loadRiders = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await apiFetch("/api/riders", {}, { baseUrl: API_CONFIG.baseUrl })
      
      if (!response.ok) {
        throw new Error(`Error al cargar riders: ${response.status}`)
      }
      
      const data = await response.json()
      setRiders(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar riders")
      console.error("[RidersPage] Load error:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRiders()
  }, [])

  const handleOpenLocationDialog = (rider: Rider) => {
    setSelectedRider(rider)
    setLocationForm({
      latitude: rider.latitude?.toString() || "",
      longitude: rider.longitude?.toString() || "",
    })
    setLocationDialogOpen(true)
  }

  const handleUpdateLocation = async () => {
    if (!selectedRider) return

    const latitude = parseFloat(locationForm.latitude)
    const longitude = parseFloat(locationForm.longitude)

    if (isNaN(latitude) || isNaN(longitude)) {
      setError("Por favor ingresa coordenadas válidas")
      return
    }

    if (latitude < -90 || latitude > 90) {
      setError("La latitud debe estar entre -90 y 90")
      return
    }

    if (longitude < -180 || longitude > 180) {
      setError("La longitud debe estar entre -180 y 180")
      return
    }

    try {
      setUpdatingLocation(true)
      setError(null)

      const response = await apiFetch(
        `/api/riders/${selectedRider.id}/location`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            latitude,
            longitude,
          }),
        },
        { baseUrl: API_CONFIG.baseUrl }
      )

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Error al actualizar ubicación: ${response.status} - ${errorText}`)
      }

      // Actualizar el rider en la lista
      const updatedRider = await response.json()
      setRiders((prev) =>
        prev.map((r) => (r.id === selectedRider.id ? updatedRider : r))
      )

      setLocationDialogOpen(false)
      setSelectedRider(null)
      setLocationForm({ latitude: "", longitude: "" })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al actualizar ubicación")
      console.error("[RidersPage] Update location error:", err)
    } finally {
      setUpdatingLocation(false)
    }
  }

  return (
    <CommerceAppScreen mainClassName="p-4 md:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={loadRiders}
              disabled={loading}
              className="flex items-center gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Actualizar
            </Button>
            <Button
              onClick={() => router.push("/riders/create")}
              className="flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Crear Rider
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-primary rounded-lg shadow-lg">
              <Bike className="h-8 w-8 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                Riders
              </h1>
              <p className="text-muted-foreground font-medium">
                Administra los riders del sistema
              </p>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-lg flex items-start gap-3 backdrop-blur-sm">
            <XCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Error</p>
              <p className="text-sm">{error}</p>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="text-center py-12">
            <RefreshCw className="h-8 w-8 animate-spin mx-auto text-primary mb-4" />
            <p className="text-muted-foreground">Cargando riders...</p>
          </div>
        )}

        {/* Riders Grid */}
        {!loading && !error && (
          <>
            {riders.length === 0 ? (
              <Card className="p-8 text-center border-2 border-dashed">
                <Bike className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-xl font-bold mb-2">No hay riders</h3>
                <p className="text-muted-foreground mb-4">
                  Comienza creando tu primer rider
                </p>
                <Button onClick={() => router.push("/riders/create")}>
                  <Plus className="h-4 w-4 mr-2" />
                  Crear Rider
                </Button>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {riders.map((rider) => (
                  <Card
                    key={rider.id}
                    className="p-6 border-2 border-primary/20 shadow-lg hover:shadow-xl transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="text-3xl">{getVehicleIcon(rider.type)}</div>
                        <div>
                          <h3 className="font-bold text-lg">
                            {rider.first_name} {rider.surname}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            {getVehicleLabel(rider.type)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 mb-4">
                      <div className="text-sm">
                        <span className="font-semibold">Email:</span>{" "}
                        <span className="text-muted-foreground">{rider.email}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span>
                          <span className="font-semibold">Teléfono:</span>{" "}
                          <span className="text-muted-foreground">{rider.phone}</span>
                        </span>
                        <WhatsAppContactButton
                          phone={rider.phone}
                          message={`Hola ${rider.first_name}, te escribo desde DeliveryPool.`}
                        />
                      </div>
                      <div className="text-sm">
                        <span className="font-semibold">DNI:</span>{" "}
                        <span className="text-muted-foreground">
                          {rider.identification}
                        </span>
                      </div>
                      <div className="text-sm">
                        <span className="font-semibold">Patente:</span>{" "}
                        <span className="text-muted-foreground">
                          {rider.license_plate}
                        </span>
                      </div>
                      {rider.latitude !== null && rider.latitude !== undefined && 
                       rider.longitude !== null && rider.longitude !== undefined && (
                        <div className="text-sm">
                          <span className="font-semibold">Ubicación:</span>{" "}
                          <span className="text-muted-foreground">
                            {rider.latitude.toFixed(6)}, {rider.longitude.toFixed(6)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between mt-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant={rider.on_shift ? "default" : "secondary"}
                          className={
                            rider.on_shift
                              ? "bg-green-500/20 text-green-700 dark:bg-green-500/20 dark:text-green-300 border-green-300/50"
                              : "bg-gray-500/20 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300 border-gray-300/50"
                          }
                        >
                          {rider.on_shift ? (
                            <>
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              En turno
                            </>
                          ) : (
                            <>
                              <XCircle className="h-3 w-3 mr-1" />
                              Fuera de turno
                            </>
                          )}
                        </Badge>
                        <Badge
                          variant={rider.active ? "default" : "secondary"}
                          className={
                            rider.active
                              ? "bg-blue-500/20 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border-blue-300/50"
                              : "bg-red-500/20 text-red-700 dark:bg-red-500/20 dark:text-red-300 border-red-300/50"
                          }
                        >
                          {rider.active ? "Activo" : "Inactivo"}
                        </Badge>
                      </div>
                      <Dialog open={locationDialogOpen && selectedRider?.id === rider.id} onOpenChange={setLocationDialogOpen}>
                        <DialogTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenLocationDialog(rider)}
                            className="flex items-center gap-1"
                          >
                            <MapPin className="h-3 w-3" />
                            Ubicación
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-[425px]">
                          <DialogHeader>
                            <DialogTitle>Editar Ubicación</DialogTitle>
                            <DialogDescription>
                              Actualiza la ubicación de {rider.first_name} {rider.surname}
                            </DialogDescription>
                          </DialogHeader>
                          <div className="grid gap-4 py-4">
                            <div className="grid gap-2">
                              <Label htmlFor="latitude">Latitud</Label>
                              <Input
                                id="latitude"
                                type="number"
                                step="any"
                                value={locationForm.latitude}
                                onChange={(e) =>
                                  setLocationForm((prev) => ({
                                    ...prev,
                                    latitude: e.target.value,
                                  }))
                                }
                                placeholder="-34.6037"
                              />
                            </div>
                            <div className="grid gap-2">
                              <Label htmlFor="longitude">Longitud</Label>
                              <Input
                                id="longitude"
                                type="number"
                                step="any"
                                value={locationForm.longitude}
                                onChange={(e) =>
                                  setLocationForm((prev) => ({
                                    ...prev,
                                    longitude: e.target.value,
                                  }))
                                }
                                placeholder="-58.3816"
                              />
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Latitud: -90 a 90 | Longitud: -180 a 180
                            </p>
                          </div>
                          <DialogFooter>
                            <Button
                              variant="outline"
                              onClick={() => {
                                setLocationDialogOpen(false)
                                setLocationForm({ latitude: "", longitude: "" })
                              }}
                            >
                              Cancelar
                            </Button>
                            <Button
                              onClick={handleUpdateLocation}
                              disabled={updatingLocation}
                            >
                              {updatingLocation ? (
                                <>
                                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                                  Actualizando...
                                </>
                              ) : (
                                "Guardar"
                              )}
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </CommerceAppScreen>
  )
}
