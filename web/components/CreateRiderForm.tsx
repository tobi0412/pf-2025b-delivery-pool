"use client"

import type React from "react"
import { useState } from "react"
import { Bike, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { apiFetch } from "@/lib/api-client"

type VehicleType = "BIKE" | "MOTORCYCLE" | "CAR"

interface CreateRiderRequest {
  first_name: string
  surname: string
  email: string
  phone: string
  identification: string
  type: VehicleType | ""
  license_plate: string
  payout_cbu: string
  payout_alias: string
  active: boolean
  latitude?: number | null
  longitude?: number | null
}

interface CreateRiderFormProps {
  onError: (error: string | null) => void
  apiBaseUrl: string
  onSuccess?: () => void
}

export function CreateRiderForm({
  onError,
  apiBaseUrl,
  onSuccess,
}: CreateRiderFormProps) {
  const [formData, setFormData] = useState<CreateRiderRequest>({
    first_name: "",
    surname: "",
    email: "",
    phone: "",
    identification: "",
    type: "",
    license_plate: "",
    payout_cbu: "",
    payout_alias: "",
    active: true,
    latitude: null,
    longitude: null,
  })
  const [submitting, setSubmitting] = useState(false)

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type } = e.target

    setFormData((prev) => ({
      ...prev,
      [name]: type === "number" ? (value === "" ? null : parseFloat(value)) : value,
    }))
  }

  const handleSelectChange = (name: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))
  }

  const handleSwitchChange = (name: string, checked: boolean) => {
    setFormData((prev) => ({
      ...prev,
      [name]: checked,
    }))
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (
      !formData.first_name ||
      !formData.surname ||
      !formData.email ||
      !formData.phone ||
      !formData.identification ||
      !formData.type ||
      !formData.license_plate ||
      !formData.payout_cbu
    ) {
      onError("Por favor completa todos los campos requeridos")
      return
    }

    // Validar formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(formData.email)) {
      onError("Por favor ingresa un email válido")
      return
    }
    const normalizedCbu = formData.payout_cbu.replace(/\s+/g, "")
    if (!/^\d{22}$/.test(normalizedCbu)) {
      onError("El CBU debe tener 22 dígitos")
      return
    }

    try {
      setSubmitting(true)
      onError(null)

      const response = await apiFetch("/api/riders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          first_name: formData.first_name,
          surname: formData.surname,
          email: formData.email,
          phone: formData.phone,
          identification: formData.identification,
          type: formData.type,
          license_plate: formData.license_plate,
          payout_cbu: normalizedCbu,
          payout_alias: formData.payout_alias.trim() || null,
          active: formData.active,
          latitude: formData.latitude,
          longitude: formData.longitude,
        }),
      }, { baseUrl: apiBaseUrl })

      if (!response.ok) {
        const errorText = await response.text()
        console.error("Error response:", errorText)
        throw new Error(`Error al crear el rider: ${response.status} - ${errorText}`)
      }

      // Reset form
      setFormData({
        first_name: "",
        surname: "",
        email: "",
        phone: "",
        identification: "",
        type: "",
        license_plate: "",
        payout_cbu: "",
        payout_alias: "",
        active: true,
        latitude: null,
        longitude: null,
      })
      onError(null)
      onSuccess?.()
    } catch (err) {
      onError(err instanceof Error ? err.message : "Error al crear el rider")
      console.error("[CreateRiderForm] Submit error:", err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="p-6 border-2 border-primary/20 shadow-xl bg-card hover:shadow-2xl transition-shadow">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <Bike className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold text-foreground">Crear Rider</h2>
        </div>
        <div className="h-1 w-16 bg-gradient-to-r from-primary to-accent rounded-full mt-2"></div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* First Name */}
          <div>
            <Label htmlFor="first_name" className="block text-sm font-bold text-foreground mb-2">
              Nombre *
            </Label>
            <Input
              id="first_name"
              name="first_name"
              type="text"
              value={formData.first_name}
              onChange={handleInputChange}
              required
              placeholder="Juan"
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          {/* Surname */}
          <div>
            <Label htmlFor="surname" className="block text-sm font-bold text-foreground mb-2">
              Apellido *
            </Label>
            <Input
              id="surname"
              name="surname"
              type="text"
              value={formData.surname}
              onChange={handleInputChange}
              required
              placeholder="Pérez"
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>

        {/* Email */}
        <div>
          <Label htmlFor="email" className="block text-sm font-bold text-foreground mb-2">
            Email *
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleInputChange}
            required
            placeholder="juan.perez@example.com"
            className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Phone */}
          <div>
            <Label htmlFor="phone" className="block text-sm font-bold text-foreground mb-2">
              Teléfono *
            </Label>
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

          {/* Identification */}
          <div>
            <Label htmlFor="identification" className="block text-sm font-bold text-foreground mb-2">
              DNI *
            </Label>
            <Input
              id="identification"
              name="identification"
              type="text"
              value={formData.identification}
              onChange={handleInputChange}
              required
              placeholder="12345678"
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Vehicle Type */}
          <div>
            <Label htmlFor="type" className="block text-sm font-bold text-foreground mb-2">
              Tipo de Vehículo *
            </Label>
            <Select
              value={formData.type}
              onValueChange={(value) => handleSelectChange("type", value)}
              required
            >
              <SelectTrigger className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all">
                <SelectValue placeholder="Selecciona un tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BIKE">
                  <span className="flex items-center gap-2">
                    <span>🚲</span>
                    <span>Bicicleta</span>
                  </span>
                </SelectItem>
                <SelectItem value="MOTORCYCLE">
                  <span className="flex items-center gap-2">
                    <span>🏍️</span>
                    <span>Moto</span>
                  </span>
                </SelectItem>
                <SelectItem value="CAR">
                  <span className="flex items-center gap-2">
                    <span>🚗</span>
                    <span>Auto</span>
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* License Plate */}
          <div>
            <Label htmlFor="license_plate" className="block text-sm font-bold text-foreground mb-2">
              Patente *
            </Label>
            <Input
              id="license_plate"
              name="license_plate"
              type="text"
              value={formData.license_plate}
              onChange={handleInputChange}
              required
              placeholder="ABC123"
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="payout_cbu" className="block text-sm font-bold text-foreground mb-2">
              CBU de cobro *
            </Label>
            <Input
              id="payout_cbu"
              name="payout_cbu"
              type="text"
              inputMode="numeric"
              value={formData.payout_cbu}
              onChange={handleInputChange}
              required
              maxLength={22}
              placeholder="0000000000000000000000"
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          <div>
            <Label htmlFor="payout_alias" className="block text-sm font-bold text-foreground mb-2">
              Alias de cobro (opcional)
            </Label>
            <Input
              id="payout_alias"
              name="payout_alias"
              type="text"
              value={formData.payout_alias}
              onChange={handleInputChange}
              placeholder="mi.alias.mp"
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>

        {/* Location Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="latitude" className="block text-sm font-bold text-foreground mb-2">
              Latitud (Opcional)
            </Label>
            <Input
              id="latitude"
              name="latitude"
              type="number"
              step="any"
              value={formData.latitude?.toString() || ""}
              onChange={handleInputChange}
              placeholder="-34.6037"
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          <div>
            <Label htmlFor="longitude" className="block text-sm font-bold text-foreground mb-2">
              Longitud (Opcional)
            </Label>
            <Input
              id="longitude"
              name="longitude"
              type="number"
              step="any"
              value={formData.longitude?.toString() || ""}
              onChange={handleInputChange}
              placeholder="-58.3816"
              className="w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground -mt-2">
          Latitud: -90 a 90 | Longitud: -180 a 180
        </p>

        {/* Active Switch */}
        <div className="pt-2">
          <div className="flex items-center justify-between p-4 border-2 border-primary/20 rounded-lg">
            <Label htmlFor="active" className="text-sm font-bold text-foreground">
              Activo
            </Label>
            <Switch
              id="active"
              checked={formData.active}
              onCheckedChange={(checked) => handleSwitchChange("active", checked)}
            />
          </div>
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
              Crear Rider
            </>
          )}
        </Button>
      </form>
    </Card>
  )
}
