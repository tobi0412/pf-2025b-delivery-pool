"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { AtSign, Landmark, Mail, MapPin, Pencil, Phone, ShieldCheck, Store, UsersRound } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import EditBusinessProfileDialog, {
  type BusinessDetail,
} from "@/components/commerce/EditBusinessProfileDialog"
import {
  CommerceHero,
  CommerceInfoRow,
  commercePanelClass,
  commercePanelHeaderClass,
  CommerceEmpty,
} from "@/components/commerce/commerce-ui"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"

const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY ?? ""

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
  return local.slice(0, 2).toUpperCase()
}

function mapBusinessDetail(raw: Record<string, unknown>): BusinessDetail | null {
  const id = typeof raw.id === "number" ? raw.id : null
  if (id == null) return null
  return {
    id,
    name: String(raw.name ?? ""),
    address: String(raw.address ?? ""),
    email: raw.email != null ? String(raw.email) : null,
    phone: raw.phone != null ? String(raw.phone) : null,
    active: raw.active === false ? false : true,
    pool_id: typeof raw.pool_id === "number" ? raw.pool_id : null,
    latitude: typeof raw.latitude === "number" ? raw.latitude : null,
    longitude: typeof raw.longitude === "number" ? raw.longitude : null,
    pool_center_latitude:
      typeof raw.pool_center_latitude === "number" ? raw.pool_center_latitude : null,
    pool_center_longitude:
      typeof raw.pool_center_longitude === "number" ? raw.pool_center_longitude : null,
    pool_operation_radius_meters:
      typeof raw.pool_operation_radius_meters === "number"
        ? raw.pool_operation_radius_meters
        : null,
    payout_cbu: raw.payout_cbu != null ? String(raw.payout_cbu) : null,
    payout_alias: raw.payout_alias != null ? String(raw.payout_alias) : null,
  }
}

type AdminProfile = {
  auth_user_id: string
  email: string | null
  name: string | null
  payout_cbu: string | null
  payout_alias: string | null
}

export default function ProfilePage() {
  const {
    loading: shellLoading,
    userEmail,
    businesses: shellBusinesses,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
    authFetch,
    role,
  } = useCommerceAppShell()

  const [business, setBusiness] = useState<BusinessDetail | null>(null)
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null)
  const [detailLoading, setDetailLoading] = useState(true)
  const [editOpen, setEditOpen] = useState(false)
  const [adminEditing, setAdminEditing] = useState(false)
  const [adminName, setAdminName] = useState("")
  const [adminCbu, setAdminCbu] = useState("")
  const [adminAlias, setAdminAlias] = useState("")
  const [adminError, setAdminError] = useState<string | null>(null)

  const loadBusiness = useCallback(async () => {
    setDetailLoading(true)
    if (role === "admin") {
      const profileRes = await authFetch("/api/admin/me/profile")
      if (profileRes.ok) {
        const profile: AdminProfile = await profileRes.json()
        setAdminProfile(profile)
        setAdminName(profile.name ?? "")
        setAdminCbu(profile.payout_cbu ?? "")
        setAdminAlias(profile.payout_alias ?? "")
      } else {
        setAdminProfile(null)
      }
      setBusiness(null)
      setDetailLoading(false)
      return
    }
    const listRes = await authFetch("/api/businesses")
    if (!listRes.ok) {
      setBusiness(null)
      setDetailLoading(false)
      return
    }
    const list = (await listRes.json()) as Record<string, unknown>[]
    const first = Array.isArray(list) && list.length > 0 ? list[0] : null
    const id = first && typeof first.id === "number" ? first.id : null
    if (id == null) {
      setBusiness(null)
      setDetailLoading(false)
      return
    }
    const detailRes = await authFetch(`/api/businesses/${id}`)
    if (detailRes.ok) {
      const raw = (await detailRes.json()) as Record<string, unknown>
      setBusiness(mapBusinessDetail(raw))
    } else {
      setBusiness(first ? mapBusinessDetail(first) : null)
    }
    setDetailLoading(false)
  }, [authFetch, role])

  useEffect(() => {
    if (shellLoading) return
    void loadBusiness()
  }, [shellLoading, loadBusiness])

  const displayName = role === "admin" ? adminProfile?.name : business?.name ?? shellBusinesses[0]?.name
  const initials = initialsFromLabel(displayName, userEmail)

  const saveAdminProfile = async () => {
    setAdminError(null)
    const normalizedCbu = adminCbu.replace(/\s+/g, "")
    if (!/^\d{22}$/.test(normalizedCbu)) {
      setAdminError("El CBU debe tener 22 dígitos.")
      return
    }
    const res = await authFetch("/api/admin/me/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: adminName.trim(),
        payout_cbu: normalizedCbu,
        payout_alias: adminAlias.trim() || null,
      }),
    })
    if (!res.ok) {
      setAdminError(await res.text())
      return
    }
    const profile: AdminProfile = await res.json()
    setAdminProfile(profile)
    setAdminEditing(false)
  }

  if (shellLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted/30 to-background">
        <p className="text-sm text-muted-foreground">Cargando perfil…</p>
      </div>
    )
  }

  return (
    <CommercePageFrame
      email={userEmail}
      businesses={shellBusinesses}
      selectedBusinessId={selectedBusinessId}
      onBusinessChange={setSelectedBusinessId}
      onSignOut={handleSignOut}
      maxWidth="2xl"
      role={role}
    >
      <CommerceHero
        title="Mi perfil"
        description={
          role === "admin"
            ? "Tu cuenta administradora y los datos de cobro que ven los comercios."
            : "Tu cuenta de acceso y los datos del comercio en DeliveryPool."
        }
        actions={
          role === "admin" ? (
            <Button
              type="button"
              variant="outline"
              className="gap-2 font-semibold shadow-sm"
              onClick={() => setAdminEditing((v) => !v)}
            >
              <Pencil className="h-4 w-4" />
              Editar admin
            </Button>
          ) : business ? (
            <Button
              type="button"
              variant="outline"
              className="gap-2 font-semibold shadow-sm"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="h-4 w-4" />
              Editar comercio
            </Button>
          ) : null
        }
      />

      {detailLoading ? (
        <Card className="border border-border/70 p-10 text-center shadow-lg">
          <p className="text-sm text-muted-foreground">Cargando datos…</p>
        </Card>
      ) : role === "admin" ? (
        <Card className={commercePanelClass}>
          <div className={commercePanelHeaderClass}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar className="h-20 w-20 border-2 border-border shadow-md">
                <AvatarFallback className="bg-primary text-xl font-bold text-primary-foreground">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="truncate text-xl font-bold text-foreground">
                  {adminProfile?.name || "Administrador"}
                </p>
                <p className="flex items-center gap-2 break-all text-sm text-muted-foreground">
                  <Mail className="h-4 w-4 shrink-0" />
                  {userEmail ?? adminProfile?.email ?? "—"}
                </p>
                <Badge variant="default" className="gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  Cuenta administradora
                </Badge>
              </div>
            </div>
          </div>
          <div className="space-y-6 p-5 sm:p-6">
            {adminEditing ? (
              <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
                <div className="space-y-2">
                  <Label htmlFor="admin-name">Nombre</Label>
                  <Input id="admin-name" value={adminName} onChange={(e) => setAdminName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-cbu">CBU de administración</Label>
                  <Input id="admin-cbu" value={adminCbu} onChange={(e) => setAdminCbu(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-alias">Alias</Label>
                  <Input id="admin-alias" value={adminAlias} onChange={(e) => setAdminAlias(e.target.value)} />
                </div>
                {adminError ? <p className="text-sm text-destructive">{adminError}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => void saveAdminProfile()}>
                    Guardar
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setAdminEditing(false)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
                <CommerceInfoRow icon={Landmark} label="CBU admin" value={adminProfile?.payout_cbu || "—"} />
                <CommerceInfoRow icon={AtSign} label="Alias admin" value={adminProfile?.payout_alias || "—"} />
              </div>
            )}
            <Button className="gap-2 font-semibold shadow-md" asChild>
              <Link href="/pools">
                <UsersRound className="h-4 w-4" />
                Administrar pools
              </Link>
            </Button>
          </div>
        </Card>
      ) : !business ? (
        <CommerceEmpty
          icon={Store}
          title="Todavía no hay un comercio cargado"
          description="Completá el alta desde operaciones para crear pedidos y usar el mapa."
          action={
            <Button variant="outline" className="font-semibold shadow-md" asChild>
              <Link href="/">Ir a operaciones</Link>
            </Button>
          }
        />
      ) : (
        <Card className={commercePanelClass}>
          <div className={commercePanelHeaderClass}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar className="h-20 w-20 border-2 border-border shadow-md">
                <AvatarFallback className="bg-primary text-xl font-bold text-primary-foreground">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="truncate text-xl font-bold text-foreground">
                  {business.name || "Tu comercio"}
                </p>
                <p className="flex items-center gap-2 break-all text-sm text-muted-foreground">
                  <Mail className="h-4 w-4 shrink-0" />
                  {userEmail ?? "—"}
                  <span className="text-xs">(acceso a la app)</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={business.active === false ? "secondary" : "default"}>
                    {business.active === false ? "Comercio inactivo" : "Comercio activo"}
                  </Badge>
                  {business.pool_id != null ? (
                    <Badge variant="outline" className="gap-1 border-primary/30">
                      <UsersRound className="h-3 w-3" />
                      En cooperativa
                    </Badge>
                  ) : (
                    <Badge variant="outline">Sin pool</Badge>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Datos del local
              </p>
              <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
                <CommerceInfoRow icon={MapPin} label="Dirección" value={business.address || "—"} />
                {business.phone ? (
                  <CommerceInfoRow icon={Phone} label="Teléfono" value={business.phone} />
                ) : null}
                {business.email ? (
                  <CommerceInfoRow icon={Mail} label="Correo del comercio" value={business.email} />
                ) : null}
              </div>
            </div>

            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Datos de cobro
              </p>
              <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
                <CommerceInfoRow icon={Landmark} label="CBU" value={business.payout_cbu || "—"} />
                <CommerceInfoRow icon={AtSign} label="Alias" value={business.payout_alias || "—"} />
              </div>
            </div>

            <Separator />

            <div className="flex flex-wrap gap-2">
              {business.pool_id != null ? (
                <Button className="gap-2 font-semibold shadow-md" asChild>
                  <Link href="/pools">
                    <UsersRound className="h-4 w-4" />
                    Ver cooperativa
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" className="gap-2 font-semibold" asChild>
                  <Link href="/pools">Unirme o crear pool</Link>
                </Button>
              )}
              <Button variant="outline" asChild>
                <Link href="/">Ir a operaciones</Link>
              </Button>
            </div>
          </div>
        </Card>
      )}

      <EditBusinessProfileDialog
        business={business}
        open={editOpen}
        onOpenChange={setEditOpen}
        authFetch={authFetch}
        geoapifyApiKey={GEOAPIFY_API_KEY}
        onSaved={() => void loadBusiness()}
      />
    </CommercePageFrame>
  )
}
