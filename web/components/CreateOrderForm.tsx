"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { GeoapifyGeocoderAutocomplete } from "@geoapify/react-geocoder-autocomplete"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { apiFetch } from "@/lib/api-client"
import { localDatetimeInputToUtcIso } from "@/lib/datetime-utc"
import { latLonFromGeoapifyPlace } from "@/lib/geoapify-place"
import { persistResolvedMapPositionIfNeeded } from "@/lib/persist-geocoded-coords"
import { resolveMapPositionWithOptionalGeocode } from "@/lib/resolve-map-position"
import type { PoolGeoCircle } from "@/lib/public-pool-geo"

// Type definitions
interface CreateOrderRequest {
  description: string
  destinationAddress: string
  destinationLatitude?: number | null
  destinationLongitude?: number | null
  businessId: number
  amount: number
  notes: string | null
  clientPhone: string
  estimatedReadyTime: string
  paymentMethod: "CASH" | "TRANSFER"
}

interface CreateOrderFormProps {
  selectedBusinessId: number
  onError: (error: string | null) => void
  apiBaseUrl: string
  geoapifyApiKey: string
  onSuccess?: () => void
  embedded?: boolean
}

export function CreateOrderForm({
  selectedBusinessId,
  onError,
  apiBaseUrl,
  geoapifyApiKey,
  onSuccess,
  embedded = false,
}: CreateOrderFormProps) {
  const [formData, setFormData] = useState<CreateOrderRequest>({
    description: "",
    destinationAddress: "",
    destinationLatitude: null,
    destinationLongitude: null,
    businessId: 0,
    amount: 0,
    notes: null,
    clientPhone: "",
    estimatedReadyTime: "",
    paymentMethod: "CASH",
  })
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [geocodePendingMessage, setGeocodePendingMessage] = useState<string | null>(null)
  const [businessLocation, setBusinessLocation] = useState<{ lat: number; lon: number } | null>(null)
  const [poolDestinationFilter, setPoolDestinationFilter] = useState<PoolGeoCircle | null>(null)
  // Obtener coordenadas del business (persistidas o geocode con caché) cuando cambie selectedBusinessId
  useEffect(() => {
    const fetchBusinessLocation = async () => {
      if (!selectedBusinessId || !geoapifyApiKey) {
        setBusinessLocation(null)
        setPoolDestinationFilter(null)
        return
      }

      try {
        const response = await apiFetch(`/api/businesses/${selectedBusinessId}`, {}, { baseUrl: apiBaseUrl })
        if (!response.ok) {
          console.error("Error obteniendo business:", response.status)
          setBusinessLocation(null)
          setPoolDestinationFilter(null)
          return
        }

        const business = (await response.json()) as {
          address?: string
          latitude?: number | null
          longitude?: number | null
          pool_center_latitude?: number | null
          pool_center_longitude?: number | null
          pool_operation_radius_meters?: number | null
        }
        const pcLat = business.pool_center_latitude
        const pcLon = business.pool_center_longitude
        const pr = business.pool_operation_radius_meters
        if (
          pcLat != null &&
          pcLon != null &&
          pr != null &&
          Number.isFinite(pcLat) &&
          Number.isFinite(pcLon) &&
          Number.isFinite(pr) &&
          pr > 0
        ) {
          setPoolDestinationFilter({ lat: pcLat, lon: pcLon, radiusMeters: pr })
        } else {
          setPoolDestinationFilter(null)
        }
        const resolved = await resolveMapPositionWithOptionalGeocode({
          address: business.address ?? "",
          latitude: business.latitude,
          longitude: business.longitude,
          apiKey: geoapifyApiKey,
        })
        if (!resolved) {
          setBusinessLocation(null)
          return
        }
        await persistResolvedMapPositionIfNeeded(apiBaseUrl, "business", selectedBusinessId, resolved)
        setBusinessLocation({ lat: resolved.coords[0], lon: resolved.coords[1] })
      } catch (error) {
        console.error("Error obteniendo ubicación del business:", error)
        setBusinessLocation(null)
        setPoolDestinationFilter(null)
      }
    }

    fetchBusinessLocation()
  }, [selectedBusinessId, apiBaseUrl, geoapifyApiKey])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target

    setFormData((prev) => ({
      ...prev,
      [name]:
        name === "amount"
          ? Number.parseFloat(value) || 0
          : name === "notes"
            ? value || null
            : value,
      ...(name === "destinationAddress"
        ? { destinationLatitude: null, destinationLongitude: null }
        : {}),
    }))

    // Limpiar error del campo cuando el usuario empieza a escribir
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const newErrors = { ...prev }
        delete newErrors[name]
        return newErrors
      })
    }
  }

  const handleSelectChange = (name: keyof CreateOrderRequest, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))

    // Limpiar error del campo cuando el usuario selecciona
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const newErrors = { ...prev }
        delete newErrors[name]
        return newErrors
      })
    }
  }

  // Función para validar formato de teléfono argentino
  const validatePhoneNumber = (phone: string): boolean => {
    if (!phone || phone.trim() === "") {
      return false
    }
    
    // Remover espacios, guiones y paréntesis para contar dígitos
    const cleanedPhone = phone.replace(/[\s\-\(\)]/g, "")
    
    // Remover el + y el código de país si existe para validar solo los dígitos
    let digitsOnly = cleanedPhone.replace(/\+/g, "")
    
    // Si empieza con 54 (código de país), removerlo
    if (digitsOnly.startsWith("54")) {
      digitsOnly = digitsOnly.substring(2)
      // Si después tiene un 9 (indicador de móvil), removerlo también
      if (digitsOnly.startsWith("9")) {
        digitsOnly = digitsOnly.substring(1)
      }
    }
    
    // Validar que tenga entre 8 y 10 dígitos (área 2-4 dígitos + número 4-8 dígitos)
    if (digitsOnly.length < 8 || digitsOnly.length > 10) {
      return false
    }
    
    // Validar que solo contenga números, espacios, guiones, paréntesis y +
    const phoneRegex = /^[\d\s\+\-\(\)]+$/
    if (!phoneRegex.test(phone)) {
      return false
    }
    
    // Validar formatos comunes:
    // +54 9 11 1234-5678, +5491112345678, +54 11 1234-5678, +541112345678
    // 11 1234-5678, 1112345678, 11-1234-5678
    // 1234-5678, 12345678 (menos común, pero válido)
    
    const formats = [
      /^\+54\s?9?\s?\d{2,4}\s?\d{4}\s?\d{4}$/,  // +54 9 11 1234 5678 o variaciones
      /^\+54\s?9\s?\d{2}\s?\d{4}[-]?\d{4}$/,    // +54 9 11 1234-5678
      /^\d{2,4}\s?\d{4}\s?\d{4}$/,              // 11 1234 5678 o variaciones
      /^\d{2,4}[-]?\d{4}[-]?\d{4}$/,            // 11-1234-5678 o 1112345678
      /^\d{4}[-]?\d{4}$/,                        // 1234-5678 o 12345678
    ]
    
    return formats.some(format => format.test(phone))
  }

  const handlePlaceSelect = (value: unknown | null) => {
    if (!value || typeof value !== "object") return
    const formatted =
      "properties" in value ? (value as { properties?: { formatted?: string } }).properties?.formatted : undefined
    if (!formatted) return
    const ll = latLonFromGeoapifyPlace(value)
    setFormData((prev) => ({
      ...prev,
      destinationAddress: formatted,
      destinationLatitude: ll?.lat ?? null,
      destinationLongitude: ll?.lon ?? null,
    }))

    if (fieldErrors.destinationAddress) {
      setFieldErrors((prev) => {
        const newErrors = { ...prev }
        delete newErrors.destinationAddress
        return newErrors
      })
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    // Limpiar errores previos
    setFieldErrors({})
    onError(null)

    // Validar que selectedBusinessId sea un número válido
    if (!selectedBusinessId || selectedBusinessId <= 0 || !Number.isInteger(selectedBusinessId)) {
      console.error("[CreateOrderForm] businessId inválido:", selectedBusinessId)
      onError("Por favor selecciona un comercio válido")
      return
    }

    const errors: Record<string, string> = {}

    // Validar descripción
    if (!formData.description || formData.description.trim() === "") {
      errors.description = "La descripción es requerida"
    }

    // Validar dirección
    if (!formData.destinationAddress || formData.destinationAddress.trim() === "") {
      errors.destinationAddress = "La dirección de destino es requerida"
    }

    // Validar método de pago
    if (!formData.paymentMethod) {
      errors.paymentMethod = "El método de pago es requerido"
    }

    // Validar teléfono
    if (!formData.clientPhone || formData.clientPhone.trim() === "") {
      errors.clientPhone = "El teléfono del cliente es requerido"
    } else if (!validatePhoneNumber(formData.clientPhone)) {
      errors.clientPhone = "Formato inválido. Formatos válidos: +54 9 11 1234-5678, 11 1234-5678, 1112345678"
    }

    // Validar monto
    if (formData.amount <= 0) {
      errors.amount = "El monto debe ser mayor a 0"
    }

    // Si hay errores, mostrarlos y detener el envío
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    try {
      setSubmitting(true)
      onError(null)

      const requestBody: Record<string, unknown> = {
        description: formData.description,
        destination_address: formData.destinationAddress,
        business_id: selectedBusinessId,
        amount: formData.amount,
        notes: formData.notes && formData.notes.trim() !== "" ? formData.notes : null,
        client_phone: formData.clientPhone,
        estimated_ready_time: localDatetimeInputToUtcIso(formData.estimatedReadyTime),
        payment_method: formData.paymentMethod,
      }
      if (
        formData.destinationLatitude != null &&
        formData.destinationLongitude != null &&
        Number.isFinite(formData.destinationLatitude) &&
        Number.isFinite(formData.destinationLongitude)
      ) {
        requestBody.destination_latitude = formData.destinationLatitude
        requestBody.destination_longitude = formData.destinationLongitude
      }

      console.log("[CreateOrderForm] Enviando pedido con businessId:", selectedBusinessId, "Body:", requestBody)

      const response = await apiFetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      }, { baseUrl: apiBaseUrl })

      if (!response.ok) {
        let errorMessage = `Error al crear el pedido (${response.status})`
        try {
          const errorData = await response.json()
          // Intentar extraer mensaje descriptivo del backend
          if (errorData.message) {
            errorMessage = errorData.message
          } else if (errorData.error) {
            errorMessage = errorData.error
          }
        } catch {
          // Si no es JSON, intentar leer como texto
          const errorText = await response.text()
          if (errorText) {
            errorMessage = errorText
          }
        }
        console.error("[CreateOrderForm] Error del backend:", response.status, errorMessage)
        throw new Error(errorMessage)
      }

      const created = (await response.json()) as { geocode_failed?: boolean; id?: number }
      if (created.geocode_failed) {
        setGeocodePendingMessage(
          "Pedido creado con ubicación pendiente. El sistema reintentará la geolocalización automáticamente."
        )
      } else {
        setGeocodePendingMessage(null)
      }

      // Reset form (keep selected business)
      setFormData({
        description: "",
        destinationAddress: "",
        destinationLatitude: null,
        destinationLongitude: null,
        businessId: selectedBusinessId,
        amount: 0,
        notes: null,
        clientPhone: "",
        estimatedReadyTime: "",
        paymentMethod: "CASH",
      })
      setFieldErrors({})
      onError(null)
      onSuccess?.()
    } catch (err) {
      onError(err instanceof Error ? err.message : "Error al crear el pedido")
      console.error("[CreateOrderForm] Submit error:", err)
    } finally {
      setSubmitting(false)
    }
  }

  const formContent = (
    <form onSubmit={handleSubmit} className={embedded ? "space-y-3" : "space-y-4"}>
      {geocodePendingMessage && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
          {geocodePendingMessage}
        </div>
      )}
      {/* Destination Address */}
      <div>
        <label htmlFor="destinationAddress" className={embedded ? "mb-1.5 block text-sm font-medium text-foreground" : "block text-sm font-bold text-foreground mb-2"}>
          Dirección de Destino *
        </label>
          {geoapifyApiKey ? (
            <div className="geoapify-autocomplete-wrapper">
              <GeoapifyGeocoderAutocomplete
                placeholder="Buscar dirección..."
                value={formData.destinationAddress}
                placeSelect={handlePlaceSelect}
                skipIcons={false}
                lang="es"
                filterByCountryCode={["ar"]}
                limit={5}
                allowNonVerifiedStreet={false}
                filterByCircle={
                  poolDestinationFilter
                    ? {
                        lat: poolDestinationFilter.lat,
                        lon: poolDestinationFilter.lon,
                        radiusMeters: poolDestinationFilter.radiusMeters,
                      }
                    : undefined
                }
                biasByCircle={
                  poolDestinationFilter
                    ? undefined
                    : businessLocation
                      ? {
                          lat: businessLocation.lat,
                          lon: businessLocation.lon,
                          radiusMeters: 50000,
                        }
                      : undefined
                }
              />
            </div>
          ) : (
            <>
            <Input
              id="destinationAddress"
              name="destinationAddress"
              type="text"
              value={formData.destinationAddress}
              onChange={handleInputChange}
              required
              placeholder="Calle 123, Piso 4..."
                className={`w-full px-4 py-3 border-2 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 transition-all ${
                  fieldErrors.destinationAddress
                    ? "border-destructive focus:ring-destructive focus:border-destructive"
                    : "border-primary/30 focus:ring-primary focus:border-transparent"
                }`}
              />
              {fieldErrors.destinationAddress && (
                <p className="text-sm text-destructive mt-1">{fieldErrors.destinationAddress}</p>
              )}
            </>
          )}
          {!geoapifyApiKey && (
            <p className="text-xs text-muted-foreground mt-1">
              Configura NEXT_PUBLIC_GEOAPIFY_API_KEY para habilitar autocompletado
            </p>
          )}
          {geoapifyApiKey && fieldErrors.destinationAddress && (
            <p className="text-sm text-destructive mt-1">{fieldErrors.destinationAddress}</p>
          )}
        </div>

        {/* Payment Method + Amount */}
        {embedded ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="paymentMethod" className="mb-1.5 block text-sm font-medium text-foreground">
                Método de Pago *
              </label>
              <Select
                value={formData.paymentMethod}
                onValueChange={(value) => handleSelectChange("paymentMethod", value as "CASH" | "TRANSFER")}
              >
                <SelectTrigger
                  className={`w-full border-2 focus:ring-2 transition-all ${
                    fieldErrors.paymentMethod
                      ? "border-destructive focus:ring-destructive focus:border-destructive"
                      : "border-primary/30 focus:ring-primary focus:border-transparent"
                  }`}
                >
                  <SelectValue placeholder="Seleccionar método de pago" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASH">Efectivo</SelectItem>
                  <SelectItem value="TRANSFER">Transferencia</SelectItem>
                </SelectContent>
              </Select>
              {fieldErrors.paymentMethod && (
                <p className="text-sm text-destructive mt-1">{fieldErrors.paymentMethod}</p>
              )}
            </div>
            <div>
              <label htmlFor="amount" className="mb-1.5 block text-sm font-medium text-foreground">
                Monto *
              </label>
              <Input
                id="amount"
                name="amount"
                type="number"
                step="0.01"
                min="0"
                value={formData.amount}
                onChange={handleInputChange}
                required
                placeholder="0.00"
                className={`border-2 rounded-lg focus:ring-2 transition-all ${
                  fieldErrors.amount
                    ? "border-destructive focus:ring-destructive focus:border-destructive"
                    : "border-primary/30 focus:ring-primary focus:border-transparent"
                }`}
              />
              {fieldErrors.amount && (
                <p className="text-sm text-destructive mt-1">{fieldErrors.amount}</p>
              )}
            </div>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="paymentMethod" className="block text-sm font-bold text-foreground mb-2">
                Método de Pago *
              </label>
              <Select
                value={formData.paymentMethod}
                onValueChange={(value) => handleSelectChange("paymentMethod", value as "CASH" | "TRANSFER")}
              >
                <SelectTrigger
                  className={`w-full border-2 focus:ring-2 transition-all ${
                    fieldErrors.paymentMethod
                      ? "border-destructive focus:ring-destructive focus:border-destructive"
                      : "border-primary/30 focus:ring-primary focus:border-transparent"
                  }`}
                >
                  <SelectValue placeholder="Seleccionar método de pago" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASH">Efectivo</SelectItem>
                  <SelectItem value="TRANSFER">Transferencia</SelectItem>
                </SelectContent>
              </Select>
              {fieldErrors.paymentMethod && (
                <p className="text-sm text-destructive mt-1">{fieldErrors.paymentMethod}</p>
              )}
            </div>
            <div>
              <label htmlFor="amount" className="block text-sm font-bold text-foreground mb-2">
                Monto *
              </label>
              <Input
                id="amount"
                name="amount"
                type="number"
                step="0.01"
                min="0"
                value={formData.amount}
                onChange={handleInputChange}
                required
                placeholder="0.00"
                className={`border-2 rounded-lg focus:ring-2 transition-all ${
                  fieldErrors.amount
                    ? "border-destructive focus:ring-destructive focus:border-destructive"
                    : "border-primary/30 focus:ring-primary focus:border-transparent"
                }`}
              />
              {fieldErrors.amount && (
                <p className="text-sm text-destructive mt-1">{fieldErrors.amount}</p>
              )}
            </div>
          </>
        )}

        {/* Client Phone */}
        <div>
          <label htmlFor="clientPhone" className={embedded ? "mb-1.5 block text-sm font-medium text-foreground" : "block text-sm font-bold text-foreground mb-2"}>
            Teléfono del Cliente *
          </label>
          <Input
            id="clientPhone"
            name="clientPhone"
            type="tel"
            value={formData.clientPhone}
            onChange={handleInputChange}
            required
            placeholder="+54 9 11 1234-5678 o 11 1234-5678"
            className={`w-full px-4 py-3 border-2 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 transition-all ${
              fieldErrors.clientPhone
                ? "border-destructive focus:ring-destructive focus:border-destructive"
                : "border-primary/30 focus:ring-primary focus:border-transparent"
            }`}
          />
          {fieldErrors.clientPhone ? (
            <p className="text-sm text-destructive mt-1">{fieldErrors.clientPhone}</p>
          ) : embedded ? null : (
            <p className="text-xs text-muted-foreground mt-1">
              Formatos válidos: +54 9 11 1234-5678, 11 1234-5678, 1112345678
            </p>
          )}
        </div>

        {/* Description */}
        <div>
          <label htmlFor="description" className={embedded ? "mb-1.5 block text-sm font-medium text-foreground" : "block text-sm font-bold text-foreground mb-2"}>
            Descripción *
          </label>
          <textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={handleInputChange}
            required
            rows={embedded ? 2 : 3}
            placeholder="Describe el pedido..."
            className={`w-full px-4 py-3 border-2 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 transition-all ${
              fieldErrors.description
                ? "border-destructive focus:ring-destructive focus:border-destructive"
                : "border-primary/30 focus:ring-primary focus:border-transparent"
            }`}
          />
          {fieldErrors.description && (
            <p className="text-sm text-destructive mt-1">{fieldErrors.description}</p>
          )}
        </div>

        {/* Estimated Ready Time */}
        <div>
          <label htmlFor="estimatedReadyTime" className={embedded ? "mb-1.5 block text-sm font-medium text-foreground" : "block text-sm font-bold text-foreground mb-2"}>
            Hora Estimada de Preparación
          </label>
          <Input
            id="estimatedReadyTime"
            name="estimatedReadyTime"
            type="datetime-local"
            value={formData.estimatedReadyTime}
            onChange={handleInputChange}
            className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="notes" className={embedded ? "mb-1.5 block text-sm font-medium text-foreground" : "block text-sm font-bold text-foreground mb-2"}>
            Notas
          </label>
          <textarea
            id="notes"
            name="notes"
            value={formData.notes || ""}
            onChange={handleInputChange}
            rows={embedded ? 2 : 2}
            placeholder="Notas adicionales (opcional)..."
            className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>

        {/* Submit Button */}
        <Button
          type="submit"
          disabled={submitting}
          className={`w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-lg shadow-lg hover:shadow-xl transition-all ${embedded ? "mt-2 py-2.5" : "mt-6 py-3"}`}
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
  )

  if (embedded) {
    return formContent
  }

  return (
    <Card className="p-6 border-2 border-primary/20 shadow-xl bg-card hover:shadow-2xl transition-shadow">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Cargar Nuevo</h2>
        <div className="h-1 w-16 bg-gradient-to-r from-primary to-accent rounded-full mt-2"></div>
      </div>
      {formContent}
    </Card>
  )
}

