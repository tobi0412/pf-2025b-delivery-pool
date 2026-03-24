"use client"

import type React from "react"
import { useState } from "react"
import { Store, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { GeoapifyGeocoderAutocomplete } from "@geoapify/react-geocoder-autocomplete"

// Type definitions
interface CreateBusinessRequest {
  name: string
  address: string
  email: string
  phone: string
}

interface CreateBusinessFormProps {
  onError: (error: string | null) => void
  apiBaseUrl: string
  geoapifyApiKey: string
  onSuccess?: () => void
}

export function CreateBusinessForm({
  onError,
  apiBaseUrl,
  geoapifyApiKey,
  onSuccess,
}: CreateBusinessFormProps) {
  const [formData, setFormData] = useState<CreateBusinessRequest>({
    name: "",
    address: "",
    email: "",
    phone: "",
  })
  const [submitting, setSubmitting] = useState(false)

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
  }

  const handlePlaceSelect = (value: any) => {
    if (value) {
      const formattedAddress = value.properties.formatted
      setFormData((prev) => ({
        ...prev,
        address: formattedAddress,
      }))
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (!formData.name || !formData.address || !formData.email || !formData.phone) {
      onError("Por favor completa todos los campos requeridos")
      return
    }

    // Validar formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(formData.email)) {
      onError("Por favor ingresa un email válido")
      return
    }

    try {
      setSubmitting(true)
      onError(null)

      const response = await fetch(`${apiBaseUrl}/api/businesses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: formData.name,
          address: formData.address,
          email: formData.email,
          phone: formData.phone,
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error("Error response:", errorText)
        throw new Error(`Error al crear el negocio: ${response.status} - ${errorText}`)
      }

      // Reset form
      setFormData({
        name: "",
        address: "",
        email: "",
        phone: "",
      })
      onError(null)
      onSuccess?.()
    } catch (err) {
      onError(err instanceof Error ? err.message : "Error al crear el negocio")
      console.error("[CreateBusinessForm] Submit error:", err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="p-6 border-2 border-primary/20 shadow-xl bg-card hover:shadow-2xl transition-shadow">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <Store className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold text-foreground">Crear Negocio</h2>
        </div>
        <div className="h-1 w-16 bg-gradient-to-r from-primary to-accent rounded-full mt-2"></div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Name */}
        <div>
          <label htmlFor="name" className="block text-sm font-bold text-foreground mb-2">
            Nombre del Negocio *
          </label>
          <Input
            id="name"
            name="name"
            type="text"
            value={formData.name}
            onChange={handleInputChange}
            required
            placeholder="Ej: Restaurante El Buen Sabor"
            className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>

        {/* Address */}
        <div>
          <label htmlFor="address" className="block text-sm font-bold text-foreground mb-2">
            Dirección *
          </label>
          {geoapifyApiKey ? (
            <div className="geoapify-autocomplete-wrapper">
              <GeoapifyGeocoderAutocomplete
                placeholder="Buscar dirección..."
                value={formData.address}
                placeSelect={handlePlaceSelect}
                skipIcons={false}
                lang="es"
                countryCodes={["ar"]}
                limit={5}
                allowNonVerifiedStreet={false}
              />
            </div>
          ) : (
            <Input
              id="address"
              name="address"
              type="text"
              value={formData.address}
              onChange={handleInputChange}
              required
              placeholder="Calle 123, Ciudad..."
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          )}
          {!geoapifyApiKey && (
            <p className="text-xs text-muted-foreground mt-1">
              Configura NEXT_PUBLIC_GEOAPIFY_API_KEY para habilitar autocompletado
            </p>
          )}
        </div>

        {/* Email */}
        <div>
          <label htmlFor="email" className="block text-sm font-bold text-foreground mb-2">
            Email *
          </label>
          <Input
            id="email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleInputChange}
            required
            placeholder="contacto@negocio.com"
            className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>

        {/* Phone */}
        <div>
          <label htmlFor="phone" className="block text-sm font-bold text-foreground mb-2">
            Teléfono *
          </label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            value={formData.phone}
            onChange={handleInputChange}
            required
            placeholder="+54 11 1234-5678"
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
              Creando...
            </>
          ) : (
            <>
              <Send className="h-4 w-4 mr-2" />
              Crear Negocio
            </>
          )}
        </Button>
      </form>
    </Card>
  )
}

