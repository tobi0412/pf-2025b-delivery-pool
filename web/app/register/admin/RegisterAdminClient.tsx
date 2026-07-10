"use client"

import type React from "react"
import { useReducer } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Landmark, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { initialRegisterAdminPageState, registerAdminPageReducer } from "./register-admin-page-state"

export default function RegisterAdminClient() {
  const router = useRouter()
  const [state, dispatch] = useReducer(registerAdminPageReducer, initialRegisterAdminPageState)
  const { loading, error, name, email, password, payoutCbu, payoutAlias } = state

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    dispatch({ type: "submit_start" })
    const normalizedCbu = payoutCbu.replace(/\s+/g, "")
    if (!/^\d{22}$/.test(normalizedCbu)) {
      dispatch({ type: "set_error", error: "El CBU debe tener 22 dígitos." })
      return
    }
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      dispatch({ type: "set_error", error: "Supabase no está configurado." })
      return
    }
    dispatch({ type: "set_loading", loading: true })
    try {
      const res = await fetch("/api/register-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          payout_cbu: normalizedCbu,
          payout_alias: payoutAlias.trim() || null,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        error?: string
        session?: { access_token: string; refresh_token: string } | null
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
        router.replace("/pools")
        return
      }
      router.push(`/verify-email?email=${encodeURIComponent(email.trim())}`)
    } catch (err) {
      dispatch({
        type: "set_error",
        error: err instanceof Error ? err.message : "No se pudo registrar el administrador.",
      })
    } finally {
      dispatch({ type: "set_loading", loading: false })
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4 md:p-8">
      <Card className="w-full max-w-md border-border/80 p-6 shadow-xl">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <ShieldCheck className="h-5 w-5 text-primary" />
          </span>
          <div>
            <h1 className="text-2xl font-bold">Registrar administrador</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Cuenta operativa para administrar pools sin representar a un comercio.
            </p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="admin-name">Nombre</Label>
            <Input
              id="admin-name"
              value={name}
              onChange={(e) => dispatch({ type: "set_name", name: e.target.value })}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-email">Email</Label>
            <Input
              id="admin-email"
              type="email"
              value={email}
              onChange={(e) => dispatch({ type: "set_email", email: e.target.value })}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-password">Contraseña</Label>
            <Input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => dispatch({ type: "set_password", password: e.target.value })}
              required
              minLength={6}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-cbu">CBU de administración</Label>
            <Input
              id="admin-cbu"
              inputMode="numeric"
              value={payoutCbu}
              onChange={(e) => dispatch({ type: "set_payout_cbu", payoutCbu: e.target.value })}
              placeholder="22 dígitos"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-alias">Alias</Label>
            <Input
              id="admin-alias"
              value={payoutAlias}
              onChange={(e) => dispatch({ type: "set_payout_alias", payoutAlias: e.target.value })}
              placeholder="admin.pool"
            />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full gap-2" disabled={loading}>
            <Landmark className="h-4 w-4" />
            {loading ? "Registrando..." : "Crear cuenta admin"}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm">
          <Link href="/login" className="text-primary hover:underline">
            Ya tengo cuenta
          </Link>
        </p>
      </Card>
    </main>
  )
}
