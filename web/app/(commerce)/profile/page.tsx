"use client"

import { useCallback, useEffect, useReducer } from "react"
import Link from "next/link"
import { Pencil, Store } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import EditBusinessProfileDialog, {
  type BusinessDetail,
} from "@/components/commerce/EditBusinessProfileDialog"
import {
  CommerceHero,
  CommerceEmpty,
} from "@/components/commerce/commerce-ui"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import {
  initialProfilePageState,
  profilePageReducer,
  type AdminProfile,
} from "./profile-page-state"
import AdminProfilePanel from "./AdminProfilePanel"
import BusinessProfilePanel from "./BusinessProfilePanel"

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

  const [state, dispatch] = useReducer(profilePageReducer, initialProfilePageState)
  const {
    business,
    adminProfile,
    detailLoading,
    editOpen,
    adminEditing,
    adminName,
    adminCbu,
    adminAlias,
    adminError,
  } = state

  const loadBusiness = useCallback(async () => {
    dispatch({ type: "load_start" })
    if (role === "admin") {
      const profileRes = await authFetch("/api/admin/me/profile")
      if (profileRes.ok) {
        const profile: AdminProfile = await profileRes.json()
        dispatch({ type: "load_admin_success", adminProfile: profile })
      } else {
        dispatch({ type: "load_business_success", business: null })
      }
      dispatch({ type: "load_end" })
      return
    }
    const listRes = await authFetch("/api/businesses")
    if (!listRes.ok) {
      dispatch({ type: "load_business_success", business: null })
      dispatch({ type: "load_end" })
      return
    }
    const list = (await listRes.json()) as Record<string, unknown>[]
    const first = Array.isArray(list) && list.length > 0 ? list[0] : null
    const id = first && typeof first.id === "number" ? first.id : null
    if (id == null) {
      dispatch({ type: "load_business_success", business: null })
      dispatch({ type: "load_end" })
      return
    }
    const detailRes = await authFetch(`/api/businesses/${id}`)
    if (detailRes.ok) {
      const raw = (await detailRes.json()) as Record<string, unknown>
      dispatch({ type: "load_business_success", business: mapBusinessDetail(raw) })
    } else {
      dispatch({ type: "load_business_success", business: first ? mapBusinessDetail(first) : null })
    }
    dispatch({ type: "load_end" })
  }, [authFetch, role])

  useEffect(() => {
    if (shellLoading) return
    void loadBusiness()
  }, [shellLoading, loadBusiness])

  const displayName = role === "admin" ? adminProfile?.name : business?.name ?? shellBusinesses[0]?.name
  const initials = initialsFromLabel(displayName, userEmail)

  const saveAdminProfile = async () => {
    dispatch({ type: "set_admin_error", adminError: null })
    const normalizedCbu = adminCbu.replace(/\s+/g, "")
    if (!/^\d{22}$/.test(normalizedCbu)) {
      dispatch({ type: "set_admin_error", adminError: "El CBU debe tener 22 dígitos." })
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
      dispatch({ type: "set_admin_error", adminError: await res.text() })
      return
    }
    const profile: AdminProfile = await res.json()
    dispatch({ type: "save_admin_success", adminProfile: profile })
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
              onClick={() => dispatch({ type: "set_admin_editing", adminEditing: !adminEditing })}
            >
              <Pencil className="h-4 w-4" />
              Editar admin
            </Button>
          ) : business ? (
            <Button
              type="button"
              variant="outline"
              className="gap-2 font-semibold shadow-sm"
              onClick={() => dispatch({ type: "set_edit_open", editOpen: true })}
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
        <AdminProfilePanel
          adminProfile={adminProfile}
          initials={initials}
          userEmail={userEmail}
          adminEditing={adminEditing}
          adminName={adminName}
          adminCbu={adminCbu}
          adminAlias={adminAlias}
          adminError={adminError}
          onNameChange={(value) => dispatch({ type: "set_admin_name", adminName: value })}
          onCbuChange={(value) => dispatch({ type: "set_admin_cbu", adminCbu: value })}
          onAliasChange={(value) => dispatch({ type: "set_admin_alias", adminAlias: value })}
          onCancel={() => dispatch({ type: "set_admin_editing", adminEditing: false })}
          onSave={() => void saveAdminProfile()}
        />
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
        <BusinessProfilePanel business={business} initials={initials} userEmail={userEmail} />
      )}

      <EditBusinessProfileDialog
        business={business}
        open={editOpen}
        onOpenChange={(open) => dispatch({ type: "set_edit_open", editOpen: open })}
        authFetch={authFetch}
        geoapifyApiKey={GEOAPIFY_API_KEY}
        onSaved={() => void loadBusiness()}
      />
    </CommercePageFrame>
  )
}
