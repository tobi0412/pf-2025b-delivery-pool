"use client"

import { useReducer, useEffect } from "react"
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
import {
  initialRidersPageState,
  ridersPageReducer,
  type Rider,
  type VehicleType,
} from "./riders-page-state"

const API_CONFIG = {
  baseUrl:
    typeof window !== "undefined"
      ? (window as any).__DELIVERY_API_BASE_URL || "http://localhost:8080"
      : "http://localhost:8080",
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
    default: {
      const _exhaustive: never = type
      return _exhaustive
    }
  }
}

function hasGps(rider: Rider): boolean {
  return (
    rider.latitude !== null &&
    rider.latitude !== undefined &&
    rider.longitude !== null &&
    rider.longitude !== undefined
  )
}

/** Moto disponible para asignación: en turno y con GPS. */
function isActiveMoto(rider: Rider): boolean {
  return Boolean(rider.on_shift) && hasGps(rider)
}

export default function RidersPage() {
  const [state, dispatch] = useReducer(ridersPageReducer, initialRidersPageState)
  const router = useRouter()
  const activeMotos = state.riders.filter(isActiveMoto)

  const loadRiders = async () => {
    try {
      dispatch({ type: "load_start" })
      const response = await apiFetch("/api/riders", {}, { baseUrl: API_CONFIG.baseUrl })

      if (!response.ok) {
        throw new Error(`Error al cargar riders: ${response.status}`)
      }

      const data = await response.json()
      dispatch({ type: "load_success", riders: data as Rider[] })
    } catch (err) {
      dispatch({
        type: "load_error",
        error: err instanceof Error ? err.message : "Error al cargar riders",
      })
      console.error("[RidersPage] Load error:", err)
    } finally {
      dispatch({ type: "load_end" })
    }
  }

  useEffect(() => {
    void loadRiders()
  }, [])

  const handleOpenLocationDialog = (rider: Rider) => {
    dispatch({ type: "open_location_dialog", rider })
  }

  const handleUpdateLocation = async () => {
    if (!state.selectedRider) return

    const latitude = parseFloat(state.locationForm.latitude)
    const longitude = parseFloat(state.locationForm.longitude)

    if (isNaN(latitude) || isNaN(longitude)) {
      dispatch({ type: "set_error", error: "Por favor ingresa coordenadas válidas" })
      return
    }

    if (latitude < -90 || latitude > 90) {
      dispatch({ type: "set_error", error: "La latitud debe estar entre -90 y 90" })
      return
    }

    if (longitude < -180 || longitude > 180) {
      dispatch({ type: "set_error", error: "La longitud debe estar entre -180 y 180" })
      return
    }

    try {
      dispatch({ type: "update_location_start" })

      const response = await apiFetch(
        `/api/riders/${state.selectedRider.id}/location`,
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
        { baseUrl: API_CONFIG.baseUrl },
      )

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Error al actualizar ubicación: ${response.status} - ${errorText}`)
      }

      const updatedRider = (await response.json()) as Rider
      dispatch({ type: "update_location_success", rider: updatedRider })
    } catch (err) {
      dispatch({
        type: "set_error",
        error: err instanceof Error ? err.message : "Error al actualizar ubicación",
      })
      dispatch({ type: "update_location_end" })
      console.error("[RidersPage] Update location error:", err)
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
              disabled={state.loading}
              className="flex items-center gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />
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
                {!state.loading && state.riders.length > 0 ? (
                  <>
                    {" · "}
                    Motos activas: {activeMotos.length}
                    <span className="text-muted-foreground/80">
                      {" "}
                      (en turno con GPS)
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </div>
        </div>

        {state.error && (
          <div className="mb-6 p-4 bg-destructive/10 text-destructive border border-destructive/20 rounded-lg flex items-start gap-3 backdrop-blur-sm">
            <XCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Error</p>
              <p className="text-sm">{state.error}</p>
            </div>
          </div>
        )}

        {state.loading && (
          <div className="text-center py-12">
            <RefreshCw className="h-8 w-8 animate-spin mx-auto text-primary mb-4" />
            <p className="text-muted-foreground">Cargando riders...</p>
          </div>
        )}

        {!state.loading && !state.error && (
          <>
            {state.riders.length === 0 ? (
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
                {state.riders.map((rider) => (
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
                        {isActiveMoto(rider) ? (
                          <Badge
                            variant="default"
                            className="bg-emerald-500/20 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200 border-emerald-300/50"
                          >
                            <MapPin className="h-3 w-3 mr-1" />
                            Activa
                          </Badge>
                        ) : null}
                        <Badge
                          variant={rider.active ? "default" : "secondary"}
                          className={
                            rider.active
                              ? "bg-blue-500/20 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border-blue-300/50"
                              : "bg-red-500/20 text-red-700 dark:bg-red-500/20 dark:text-red-300 border-red-300/50"
                          }
                        >
                          {rider.active ? "Cuenta activa" : "Inactivo"}
                        </Badge>
                      </div>
                      <Dialog
                        open={state.locationDialogOpen && state.selectedRider?.id === rider.id}
                        onOpenChange={(open) => dispatch({ type: "set_location_dialog_open", open })}
                      >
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
                                value={state.locationForm.latitude}
                                onChange={(e) =>
                                  dispatch({
                                    type: "set_location_form",
                                    latitude: e.target.value,
                                    longitude: state.locationForm.longitude,
                                  })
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
                                value={state.locationForm.longitude}
                                onChange={(e) =>
                                  dispatch({
                                    type: "set_location_form",
                                    latitude: state.locationForm.latitude,
                                    longitude: e.target.value,
                                  })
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
                                dispatch({ type: "set_location_dialog_open", open: false })
                                dispatch({ type: "reset_location_form" })
                              }}
                            >
                              Cancelar
                            </Button>
                            <Button
                              onClick={handleUpdateLocation}
                              disabled={state.updatingLocation}
                            >
                              {state.updatingLocation ? (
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
