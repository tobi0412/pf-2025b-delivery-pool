"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Building2,
  Mail,
  MapPin,
  Phone,
  Store,
  UsersRound,
} from "lucide-react"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isRiderAccount } from "@/lib/auth-roles"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { CommerceAppNav } from "@/components/CommerceAppNav"
import { UserAccountMenu } from "@/components/UserAccountMenu"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

type BusinessApi = {
  id: number
  name: string
  address: string
  email: string | null
  phone: string | null
  active: boolean | null
  pool_id: number | null
}

export default function ProfilePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [businesses, setBusinesses] = useState<BusinessApi[]>([])

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  const handleSignOut = async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
    router.replace("/login")
  }

  useEffect(() => {
    const run = async () => {
      const sb = getSupabaseBrowserClient()
      if (!sb) {
        setLoading(false)
        return
      }
      const { data } = await sb.auth.getSession()
      if (!data.session) {
        router.replace("/login")
        return
      }
      if (isRiderAccount(data.session.user)) {
        router.replace("/")
        return
      }
      setUserEmail(data.session.user.email ?? null)

      const res = await authFetch("/api/businesses")
      if (res.ok) {
        const list: BusinessApi[] = await res.json()
        setBusinesses(Array.isArray(list) ? list : [])
      }
      setLoading(false)
    }
    void run()
  }, [authFetch, router])

  const commerceLabel =
    businesses.length === 1
      ? businesses[0].name
      : businesses.length > 1
        ? `${businesses.length} comercios`
        : null

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30">
        <p className="text-muted-foreground text-sm">Cargando perfil…</p>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-muted/40">
      <div className="mx-auto max-w-lg px-4 py-8 pb-16 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" className="-ml-2 gap-2 text-muted-foreground" asChild>
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Panel
            </Link>
          </Button>
          <nav className="flex items-center gap-1">
            <CommerceAppNav />
            <UserAccountMenu email={userEmail} commerceName={commerceLabel} onSignOut={handleSignOut} />
          </nav>
        </header>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Tu perfil</h1>
            <p className="text-sm text-muted-foreground">
              La cuenta de acceso es la del comercio: mismo usuario que gestiona pedidos y datos del local.
            </p>
          </div>
        </div>

        <Card className="overflow-hidden border shadow-sm">
          <div className="border-b bg-muted/40 px-5 py-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Mail className="h-4 w-4 text-muted-foreground" />
              Cuenta de acceso
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Correo con el que iniciás sesión (Supabase).
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="break-all text-sm font-medium text-foreground">{userEmail ?? "—"}</p>
          </div>
        </Card>

        <Card className="overflow-hidden border shadow-sm">
          <div className="border-b bg-muted/40 px-5 py-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              Datos del comercio
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Información registrada en DeliveryPool para tu negocio.
            </p>
          </div>

          <div className="divide-y">
            {businesses.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-muted-foreground">
                Todavía no hay un comercio cargado.{" "}
                <Link href="/" className="font-medium text-primary underline underline-offset-2">
                  Ir al panel para completar el alta
                </Link>
                .
              </div>
            ) : (
              businesses.map((b, idx) => (
                <div key={b.id} className="space-y-4 px-5 py-5">
                  {businesses.length > 1 && (
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      Comercio {idx + 1}
                    </p>
                  )}
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">Nombre</p>
                    <p className="font-semibold text-foreground">{b.name || "—"}</p>
                  </div>
                  <Separator />
                  <div className="flex gap-2 text-sm">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">Dirección</p>
                      <p className="text-foreground">{b.address || "—"}</p>
                    </div>
                  </div>
                  {(b.phone || b.email) && (
                    <>
                      <Separator />
                      <div className="grid gap-3 sm:grid-cols-2">
                        {b.phone ? (
                          <div className="flex gap-2 text-sm">
                            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                            <div>
                              <p className="text-xs text-muted-foreground">Teléfono</p>
                              <p className="text-foreground">{b.phone}</p>
                            </div>
                          </div>
                        ) : null}
                        {b.email ? (
                          <div className="flex gap-2 text-sm">
                            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0">
                              <p className="text-xs text-muted-foreground">Correo del comercio</p>
                              <p className="break-all text-foreground">{b.email}</p>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </>
                  )}
                  <Separator />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">
                      Estado:{" "}
                      <span className="font-medium text-foreground">
                        {b.active === false ? "Inactivo" : "Activo"}
                      </span>
                    </span>
                    {b.pool_id != null ? (
                      <Button variant="outline" size="sm" className="gap-2" asChild>
                        <Link href="/pools">
                          <UsersRound className="h-4 w-4" />
                          Cooperativa (pool)
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </main>
  )
}
