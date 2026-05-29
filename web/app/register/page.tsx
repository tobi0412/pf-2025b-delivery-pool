"use client"

import { useState, useEffect, useMemo } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { GeoapifyContext } from "@geoapify/react-geocoder-autocomplete"
import "@geoapify/geocoder-autocomplete/styles/minimal.css"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"
import { readPendingBusiness, writePendingBusiness } from "@/lib/pending-business-storage"
import { CreateBusinessForm, type BusinessFormFields } from "@/components/CreateBusinessForm"
import { fetchPublicPoolGeo, type PoolGeoCircle } from "@/lib/public-pool-geo"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

const DEFAULT_POOL_ID = Number(process.env.NEXT_PUBLIC_DEFAULT_POOL_ID) || 1
const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || ""

export default function RegisterCommercePage() {
  const router = useRouter()
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [poolRegisterFilterCircle, setPoolRegisterFilterCircle] = useState<PoolGeoCircle | null>(null)

  const initialFromPending = useMemo(() => (typeof window !== "undefined" ? readPendingBusiness() : null), [])

  useEffect(() => {
    let cancelled = false
    void fetchPublicPoolGeo(API_BASE, DEFAULT_POOL_ID).then((c) => {
      if (!cancelled) setPoolRegisterFilterCircle(c)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setChecking(false)
      setError("Falta configurar Supabase en el frontend.")
      return
    }
    getSupabaseSession(sb).then((session) => {
      if (session) {
        router.replace("/")
        return
      }
      setChecking(false)
    }).catch((err) => {
      setError(err instanceof Error ? err.message : "No se pudo leer la sesión.")
      setChecking(false)
    })
  }, [router])

  const onRegisterSubmit = async (data: BusinessFormFields, password: string) => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      throw new Error("Supabase no está configurado.")
    }

    const res = await fetch("/api/register-commerce", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: data.email.trim(),
        password,
        pool_id: DEFAULT_POOL_ID,
        business: {
          name: data.name.trim(),
          address: data.address.trim(),
          email: data.email.trim(),
          phone: data.phone.trim(),
          payout_cbu: data.payout_cbu.replace(/\s+/g, ""),
          payout_alias: data.payout_alias.trim() || null,
          ...(data.latitude != null && data.longitude != null
            ? { latitude: data.latitude, longitude: data.longitude }
            : {}),
        },
      }),
    })
    const json = (await res.json().catch(() => ({}))) as {
      error?: string
      session?: {
        access_token: string
        refresh_token: string
        expires_at?: number
        expires_in?: number
        token_type?: string
      } | null
    }
    if (!res.ok) {
      throw new Error(json.error || `Error al registrarse (${res.status})`)
    }

    if (json.session) {
      const { error: sessErr } = await sb.auth.setSession({
        access_token: json.session.access_token,
        refresh_token: json.session.refresh_token,
      })
      if (sessErr) throw sessErr
      router.replace("/")
      return
    }

    writePendingBusiness({
      name: data.name.trim(),
      address: data.address.trim(),
      phone: data.phone.trim(),
      email: data.email.trim(),
      payout_cbu: data.payout_cbu.replace(/\s+/g, ""),
      payout_alias: data.payout_alias.trim(),
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
    })
    router.push(`/verify-email?email=${encodeURIComponent(data.email.trim())}`)
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Cargando...</p>
      </div>
    )
  }

  return (
    <GeoapifyContext apiKey={GEOAPIFY_API_KEY}>
      <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8 flex items-center justify-center">
        <div className="w-full max-w-lg space-y-4">
          {error && <p className="text-sm text-red-600 text-center">{error}</p>}
          <CreateBusinessForm
            formMode="register"
            initialValues={initialFromPending ?? undefined}
            onError={setError}
            apiBaseUrl={API_BASE}
            geoapifyApiKey={GEOAPIFY_API_KEY}
            defaultPoolId={DEFAULT_POOL_ID}
            poolAddressFilterCircle={poolRegisterFilterCircle}
            onRegisterSubmit={onRegisterSubmit}
          />
          <p className="text-sm text-center">
            <Link href="/login" className="text-primary hover:underline">
              Ya tengo cuenta
            </Link>
          </p>
        </div>
      </main>
    </GeoapifyContext>
  )
}
