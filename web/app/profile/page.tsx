"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  Building2,
  Mail,
  MapPin,
  Phone,
  Store,
  UsersRound,
} from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { PageHeader } from "@/components/PageHeader"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import { useSafeBack } from "@/lib/use-safe-back"

type BusinessApi = {
  id: number
  name: string
  address: string
  email: string | null
  phone: string | null
  active: boolean | null
  pool_id: number | null
}

function initialsFromLabel(name: string | undefined | null, email: string | undefined | null): string {
  if (name?.trim()) {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase().slice(0, 2)
    }
    return name.trim().slice(0, 2).toUpperCase()
  }
  if (!email) return "?"
  const local = email.split("@")[0] ?? email
  const cleaned = local.replace(/[^a-zA-Z0-9]/g, " ").trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase().slice(0, 2)
  }
  return local.slice(0, 2).toUpperCase()
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Mail
  label: string
  value: string
}) {
  return (
    <div className="flex gap-3 text-sm">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="break-words font-medium text-foreground">{value}</p>
      </div>
    </div>
  )
}

export default function ProfilePage() {
  const goBack = useSafeBack("/")
  const {
    loading: shellLoading,
    userEmail,
    businesses: shellBusinesses,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
    authFetch,
  } = useCommerceAppShell()

  const [businesses, setBusinesses] = useState<BusinessApi[]>([])
  const [detailLoading, setDetailLoading] = useState(true)

  const loadBusinesses = useCallback(async () => {
    setDetailLoading(true)
    const res = await authFetch("/api/businesses")
    if (res.ok) {
      const list: BusinessApi[] = await res.json()
      setBusinesses(Array.isArray(list) ? list : [])
    }
    setDetailLoading(false)
  }, [authFetch])

  useEffect(() => {
    if (shellLoading) return
    void loadBusinesses()
  }, [shellLoading, loadBusinesses])

  const displayName =
    businesses.length === 1
      ? businesses[0].name
      : shellBusinesses.find((b) => b.id === selectedBusinessId)?.name ??
        businesses[0]?.name

  const initials = initialsFromLabel(displayName, userEmail)

  if (shellLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background">
        <p className="text-sm text-muted-foreground">Cargando perfil…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
      <CommerceAppHeader
        email={userEmail}
        businesses={shellBusinesses}
        selectedBusinessId={selectedBusinessId}
        onBusinessChange={setSelectedBusinessId}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-16 md:px-8">
        <PageHeader
          title="Mi perfil"
          description="Tu cuenta de acceso y los datos del comercio registrados en DeliveryPool."
          onBack={goBack}
        />

        <Card className="overflow-hidden border-2 border-muted/60 shadow-xl">
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
            <Avatar className="h-16 w-16 border-2 border-border shadow-md">
              <AvatarFallback className="bg-primary text-lg font-bold text-primary-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-lg font-bold text-foreground">
                {displayName ?? "Tu comercio"}
              </p>
              <p className="flex items-center gap-2 break-all text-sm text-muted-foreground">
                <Mail className="h-4 w-4 shrink-0" />
                {userEmail ?? "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                Cuenta de comercio · mismo usuario para pedidos y configuración del local.
              </p>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">Datos del comercio</h2>
            </div>
            <div className="mt-2 h-1 w-12 rounded-full bg-gradient-to-r from-secondary to-primary" />
          </div>

          {detailLoading ? (
            <Card className="border-2 border-muted/60 p-8 text-center shadow-lg">
              <p className="text-sm text-muted-foreground">Cargando datos…</p>
            </Card>
          ) : businesses.length === 0 ? (
            <Card className="border-2 border-primary/20 bg-card p-10 text-center shadow-xl">
              <Store className="mx-auto h-10 w-10 text-muted-foreground/70" />
              <p className="mt-3 font-bold text-foreground">Todavía no hay un comercio cargado</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                Completá el alta para empezar a crear pedidos y usar el mapa.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button variant="outline" className="font-semibold shadow-md" asChild>
                  <Link href="/">Ir al panel</Link>
                </Button>
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {businesses.map((b, idx) => (
                <Card
                  key={b.id}
                  className="space-y-4 border-2 border-muted/60 p-5 shadow-lg"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      {businesses.length > 1 ? (
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Comercio {idx + 1}
                        </p>
                      ) : null}
                      <p className="truncate text-base font-bold text-foreground">
                        {b.name || "—"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={b.active === false ? "secondary" : "default"}>
                        {b.active === false ? "Inactivo" : "Activo"}
                      </Badge>
                      {b.pool_id != null ? (
                        <Badge variant="outline" className="gap-1 border-primary/30">
                          <UsersRound className="h-3 w-3" />
                          En pool
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-4">
                    <InfoRow icon={MapPin} label="Dirección" value={b.address || "—"} />
                    {b.phone ? (
                      <InfoRow icon={Phone} label="Teléfono" value={b.phone} />
                    ) : null}
                    {b.email ? (
                      <InfoRow icon={Mail} label="Correo del comercio" value={b.email} />
                    ) : null}
                  </div>

                  {b.pool_id != null ? (
                    <Button variant="outline" size="sm" className="gap-2 font-semibold shadow-sm" asChild>
                      <Link href="/pools">
                        <UsersRound className="h-4 w-4" />
                        Ver cooperativa
                      </Link>
                    </Button>
                  ) : null}
                </Card>
              ))}

            </div>
          )}
        </div>
      </main>
    </div>
  )
}
