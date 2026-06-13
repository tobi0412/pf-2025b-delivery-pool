"use client"

import type React from "react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Landmark, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"

export default function RegisterAdminPage() {
  const router = useRouter()
  const [checking, setChecking] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [payoutCbu, setPayoutCbu] = useState("")
  const [payoutAlias, setPayoutAlias] = useState("")

  useEffect(() => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setChecking(false)
      setError("Falta configurar Supabase en el frontend.")
      return
    }
    getSupabaseSession(sb)
      .then((session) => {
        if (session) {
          router.replace("/")
          return
        }
        setChecking(false)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo leer la sesión.")
        setChecking(false)
      })
  }, [router])

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    const normalizedCbu = payoutCbu.replace(/\s+/g, "")
    if (!/^\d{22}$/.test(normalizedCbu)) {
      setError("El CBU debe tener 22 dígitos.")
      return
    }
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setError("Supabase no está configurado.")
      return
    }
    setLoading(true)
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
      setError(err instanceof Error ? err.message : "No se pudo registrar el administrador.")
    } finally {
      setLoading(false)
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Cargando...</p>
      </div>
    )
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
            <Input id="admin-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-email">Email</Label>
            <Input id="admin-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-password">Contraseña</Label>
            <Input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
              onChange={(e) => setPayoutCbu(e.target.value)}
              placeholder="22 dígitos"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-alias">Alias</Label>
            <Input
              id="admin-alias"
              value={payoutAlias}
              onChange={(e) => setPayoutAlias(e.target.value)}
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
