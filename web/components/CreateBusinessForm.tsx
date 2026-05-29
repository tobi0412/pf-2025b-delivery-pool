"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Store, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { GeoapifyGeocoderAutocomplete } from "@geoapify/react-geocoder-autocomplete"
import { apiFetch } from "@/lib/api-client"
import { latLonFromGeoapifyPlace } from "@/lib/geoapify-place"
import type { PoolGeoCircle } from "@/lib/public-pool-geo"

export interface BusinessFormFields {
  name: string
  address: string
  email: string
  phone: string
  payout_cbu: string
  payout_alias: string
  /** Punto elegido en geocoder (evita ambigüedad si solo guardáramos texto). */
  latitude?: number | null
  longitude?: number | null
}

interface CreateBusinessFormProps {
  onError: (error: string | null) => void
  apiBaseUrl: string
  geoapifyApiKey: string
  /** Pool por defecto al crear desde el panel (ej. demo CABA). */
  defaultPoolId?: number
  onSuccess?: () => void
  /** Valores iniciales (registro previo o borrador pendiente). */
  initialValues?: Partial<BusinessFormFields>
  /** Modo registro: orden email/contraseña primero y envío vía onRegisterSubmit. */
  formMode?: "create" | "register"
  /** Solo en modo register: lógica signUp + alta API (o pendiente). */
  onRegisterSubmit?: (data: BusinessFormFields, password: string) => Promise<void>
  /** Títulos del card en modo register (opcional). */
  registerHeading?: { title: string; description: string }
  /** Restringe sugerencias al disco centro+radio del pool (público Geo). */
  poolAddressFilterCircle?: PoolGeoCircle | null
}

export function CreateBusinessForm({
  onError,
  apiBaseUrl,
  geoapifyApiKey,
  defaultPoolId,
  onSuccess,
  initialValues,
  formMode = "create",
  onRegisterSubmit,
  registerHeading,
  poolAddressFilterCircle,
}: CreateBusinessFormProps) {
  const [formData, setFormData] = useState<BusinessFormFields>(() => ({
    name: initialValues?.name ?? "",
    address: initialValues?.address ?? "",
    email: initialValues?.email ?? "",
    phone: initialValues?.phone ?? "",
    payout_cbu: initialValues?.payout_cbu ?? "",
    payout_alias: initialValues?.payout_alias ?? "",
    latitude: initialValues?.latitude ?? null,
    longitude: initialValues?.longitude ?? null,
  }))
  const [password, setPassword] = useState("")
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!initialValues) return
    setFormData((prev) => ({
      name: initialValues.name !== undefined ? initialValues.name : prev.name,
      address: initialValues.address !== undefined ? initialValues.address : prev.address,
      email: initialValues.email !== undefined ? initialValues.email : prev.email,
      phone: initialValues.phone !== undefined ? initialValues.phone : prev.phone,
      payout_cbu: initialValues.payout_cbu !== undefined ? initialValues.payout_cbu : prev.payout_cbu,
      payout_alias: initialValues.payout_alias !== undefined ? initialValues.payout_alias : prev.payout_alias,
      latitude: initialValues.latitude !== undefined ? initialValues.latitude : prev.latitude,
      longitude: initialValues.longitude !== undefined ? initialValues.longitude : prev.longitude,
    }))
  }, [
    initialValues?.name,
    initialValues?.address,
    initialValues?.email,
    initialValues?.phone,
    initialValues?.payout_cbu,
    initialValues?.payout_alias,
    initialValues?.latitude,
    initialValues?.longitude,
  ])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "address" ? { latitude: null, longitude: null } : {}),
    }))
  }

  const handlePlaceSelect = (value: unknown | null) => {
    const formatted = value && typeof value === "object" && "properties" in value
      ? (value as { properties?: { formatted?: string } }).properties?.formatted
      : undefined
    if (!formatted) return
    const ll = latLonFromGeoapifyPlace(value)
    setFormData((prev) => ({
      ...prev,
      address: formatted,
      latitude: ll?.lat ?? null,
      longitude: ll?.lon ?? null,
    }))
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (!formData.name || !formData.address || !formData.email || !formData.phone || !formData.payout_cbu) {
      onError("Por favor completa todos los campos requeridos")
      return
    }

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

    if (formMode === "register") {
      if (!onRegisterSubmit) {
        onError("Configuración de registro incompleta.")
        return
      }
      if (!password || password.length < 6) {
        onError("La contraseña debe tener al menos 6 caracteres")
        return
      }
      try {
        setSubmitting(true)
        onError(null)
        await onRegisterSubmit(formData, password)
      } catch (err) {
        onError(err instanceof Error ? err.message : "No se pudo completar el registro")
      } finally {
        setSubmitting(false)
      }
      return
    }

    try {
      setSubmitting(true)
      onError(null)

      const payload: Record<string, unknown> = {
        name: formData.name,
        address: formData.address,
        email: formData.email,
        phone: formData.phone,
        payout_cbu: normalizedCbu,
        payout_alias: formData.payout_alias.trim() || null,
      }
      if (formData.latitude != null && formData.longitude != null) {
        payload.latitude = formData.latitude
        payload.longitude = formData.longitude
      }
      if (defaultPoolId != null && defaultPoolId > 0) {
        payload.pool_id = defaultPoolId
      }

      const response = await apiFetch(
        "/api/businesses",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
        { baseUrl: apiBaseUrl }
      )

      if (!response.ok) {
        const errorText = await response.text()
        console.error("Error response:", errorText)
        throw new Error(`Error al crear el negocio: ${response.status} - ${errorText}`)
      }

      setFormData({
        name: "",
        address: "",
        email: "",
        phone: "",
        payout_cbu: "",
        payout_alias: "",
        latitude: null,
        longitude: null,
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

  const inputClass =
    "w-full px-4 py-3 border-2 border-primary/30 rounded-lg bg-card text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"

  const fieldName = (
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
        className={inputClass}
      />
    </div>
  )

  const fieldAddress = (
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
            filterByCircle={
              poolAddressFilterCircle
                ? {
                    lat: poolAddressFilterCircle.lat,
                    lon: poolAddressFilterCircle.lon,
                    radiusMeters: poolAddressFilterCircle.radiusMeters,
                  }
                : undefined
            }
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
          className={inputClass}
        />
      )}
      {!geoapifyApiKey && (
        <p className="text-xs text-muted-foreground mt-1">
          Configura NEXT_PUBLIC_GEOAPIFY_API_KEY para habilitar autocompletado
        </p>
      )}
    </div>
  )

  const fieldEmail = (
    <div>
      <label htmlFor="email" className="block text-sm font-bold text-foreground mb-2">
        Email {formMode === "register" ? "de la cuenta y contacto del comercio" : ""} *
      </label>
      <Input
        id="email"
        name="email"
        type="email"
        value={formData.email}
        onChange={handleInputChange}
        required
        placeholder="contacto@negocio.com"
        className={inputClass}
        autoComplete={formMode === "register" ? "email" : undefined}
      />
    </div>
  )

  const fieldPhone = (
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
        className={inputClass}
      />
    </div>
  )

  const fieldPayoutCbu = (
    <div>
      <label htmlFor="payout_cbu" className="block text-sm font-bold text-foreground mb-2">
        CBU de cobro *
      </label>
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
        className={inputClass}
      />
    </div>
  )

  const fieldPayoutAlias = (
    <div>
      <label htmlFor="payout_alias" className="block text-sm font-bold text-foreground mb-2">
        Alias de cobro (opcional)
      </label>
      <Input
        id="payout_alias"
        name="payout_alias"
        type="text"
        value={formData.payout_alias}
        onChange={handleInputChange}
        placeholder="mi.alias.mp"
        className={inputClass}
      />
    </div>
  )

  const fieldPassword = (
    <div>
      <label htmlFor="register-password" className="block text-sm font-bold text-foreground mb-2">
        Contraseña *
      </label>
      <Input
        id="register-password"
        name="password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={6}
        placeholder="Mínimo 6 caracteres"
        className={inputClass}
        autoComplete="new-password"
      />
    </div>
  )

  const isRegister = formMode === "register"

  return (
    <Card className="p-6 border-2 border-primary/20 shadow-xl bg-card hover:shadow-2xl transition-shadow">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <Store className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold text-foreground">
            {isRegister ? registerHeading?.title ?? "Registrar comercio" : "Crear Negocio"}
          </h2>
        </div>
        <div className="h-1 w-16 bg-gradient-to-r from-primary to-accent rounded-full mt-2"></div>
        {isRegister && (
          <p className="text-muted-foreground mt-3 text-sm">
            {registerHeading?.description ??
              "Completá los datos de tu negocio. Si debés confirmar el email, el siguiente paso te guía."}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {isRegister ? (
          <>
            {fieldEmail}
            {fieldPassword}
            {fieldName}
            {fieldAddress}
            {fieldPhone}
            {fieldPayoutCbu}
            {fieldPayoutAlias}
          </>
        ) : (
          <>
            {fieldName}
            {fieldAddress}
            {fieldEmail}
            {fieldPhone}
            {fieldPayoutCbu}
            {fieldPayoutAlias}
          </>
        )}

        <Button
          type="submit"
          disabled={submitting}
          className="w-full mt-6 bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-lg shadow-lg hover:shadow-xl transition-all"
        >
          {submitting ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-current border-t-transparent mr-2"></div>
              {isRegister ? "Registrando..." : "Creando..."}
            </>
          ) : (
            <>
              <Send className="h-4 w-4 mr-2" />
              {isRegister ? "Crear cuenta y comercio" : "Crear Negocio"}
            </>
          )}
        </Button>
      </form>
    </Card>
  )
}
