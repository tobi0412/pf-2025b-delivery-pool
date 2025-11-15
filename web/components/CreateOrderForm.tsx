"use client"

import type React from "react"
import { useState } from "react"
import { Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { GeoapifyGeocoderAutocomplete } from "@geoapify/react-geocoder-autocomplete"

// Type definitions
interface CreateOrderRequest {
  description: string
  destinationAddress: string
  businessId: number
  amount: number
  notes: string | null
}

interface CreateOrderFormProps {
  selectedBusinessId: number
  onError: (error: string | null) => void
  apiBaseUrl: string
  geoapifyApiKey: string
  onSuccess?: () => void
}

export function CreateOrderForm({
  selectedBusinessId,
  onError,
  apiBaseUrl,
  geoapifyApiKey,
  onSuccess,
}: CreateOrderFormProps) {
  const [formData, setFormData] = useState<CreateOrderRequest>({
    description: "",
    destinationAddress: "",
    businessId: 0,
    amount: 0,
    notes: null,
  })
  const [submitting, setSubmitting] = useState(false)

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
    }))
  }

  const handlePlaceSelect = (value: any) => {
    if (value) {
      const formattedAddress = value.properties.formatted
      setFormData((prev) => ({
        ...prev,
        destinationAddress: formattedAddress,
      }))
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    // Validar que selectedBusinessId sea un número válido
    if (!selectedBusinessId || selectedBusinessId <= 0 || !Number.isInteger(selectedBusinessId)) {
      console.error("[CreateOrderForm] businessId inválido:", selectedBusinessId)
      onError("Por favor selecciona un comercio válido")
      return
    }

    if (!formData.description || !formData.destinationAddress) {
      onError("Por favor completa todos los campos requeridos")
      return
    }

    try {
      setSubmitting(true)
      onError(null)

      const requestBody = {
        description: formData.description,
        destinationAddress: formData.destinationAddress,
        businessId: selectedBusinessId,
        amount: formData.amount,
        notes: formData.notes && formData.notes.trim() !== "" ? formData.notes : null,
      }

      console.log("[CreateOrderForm] Enviando pedido con businessId:", selectedBusinessId, "Body:", requestBody)

      const response = await fetch(`${apiBaseUrl}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      })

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

      // Reset form (keep selected business)
      setFormData({
        description: "",
        destinationAddress: "",
        businessId: selectedBusinessId,
        amount: 0,
        notes: null,
      })
      onError(null)
      onSuccess?.()
    } catch (err) {
      onError(err instanceof Error ? err.message : "Error al crear el pedido")
      console.error("[CreateOrderForm] Submit error:", err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="p-6 border-2 border-primary/20 shadow-xl bg-card hover:shadow-2xl transition-shadow">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-foreground">Cargar Nuevo</h2>
        <div className="h-1 w-16 bg-gradient-to-r from-primary to-accent rounded-full mt-2"></div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Description */}
        <div>
          <label htmlFor="description" className="block text-sm font-bold text-foreground mb-2">
            Descripción *
          </label>
          <textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={handleInputChange}
            required
            rows={3}
            placeholder="Describe el pedido..."
            className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>

        {/* Destination Address */}
        <div>
          <label htmlFor="destinationAddress" className="block text-sm font-bold text-foreground mb-2">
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
              />
            </div>
          ) : (
            <Input
              id="destinationAddress"
              name="destinationAddress"
              type="text"
              value={formData.destinationAddress}
              onChange={handleInputChange}
              required
              placeholder="Calle 123, Piso 4..."
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          )}
          {!geoapifyApiKey && (
            <p className="text-xs text-muted-foreground mt-1">
              Configura NEXT_PUBLIC_GEOAPIFY_API_KEY para habilitar autocompletado
            </p>
          )}
        </div>

        {/* Amount */}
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
            className="border-2 border-primary/30 focus:ring-2 focus:ring-primary focus:border-transparent"
          />
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="notes" className="block text-sm font-bold text-foreground mb-2">
            Notas
          </label>
          <textarea
            id="notes"
            name="notes"
            value={formData.notes || ""}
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
  )
}

