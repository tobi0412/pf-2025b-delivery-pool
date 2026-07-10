"use client"

import type React from "react"
import { useEffect, useReducer } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { getSupabaseBrowserClient, getSupabaseSession } from "@/lib/supabase/client"
import { isRiderAccount } from "@/lib/auth-roles"
import { initialLoginPageState, loginPageReducer } from "./login-page-state"

const RIDER_WEB_MSG =
  "Esta cuenta es de repartidor. Iniciá sesión desde la app móvil DeliveryPool."

export default function LoginClient() {
  const router = useRouter()
  const [state, dispatch] = useReducer(loginPageReducer, initialLoginPageState)
  const { email, password, loading, error, info } = state

  useEffect(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("cuenta")
      if (q === "repartidor") {
        dispatch({
          type: "set_info",
          info: "Las cuentas de repartidor se usan en la app móvil, no en esta web.",
        })
      }
    }
  }, [])

  useEffect(() => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      dispatch({
        type: "set_error",
        error: "Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      })
      return
    }
    void getSupabaseSession(sb).then(async (session) => {
      const u = session?.user
      if (session && u && isRiderAccount(u)) {
        await sb.auth.signOut()
        dispatch({ type: "set_error", error: RIDER_WEB_MSG })
      }
    }).catch((err) => {
      dispatch({
        type: "set_error",
        error: err instanceof Error ? err.message : "No se pudo leer la sesión.",
      })
    })
  }, [])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    dispatch({ type: "submit_start" })
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      dispatch({ type: "set_error", error: "Supabase no está configurado." })
      return
    }
    try {
      dispatch({ type: "set_loading", loading: true })
      const { error: signErr } = await sb.auth.signInWithPassword({ email, password })
      if (signErr) throw signErr
      router.replace("/")
    } catch (err) {
      dispatch({
        type: "set_error",
        error: err instanceof Error ? err.message : "No se pudo iniciar sesión",
      })
    } finally {
      dispatch({ type: "set_loading", loading: false })
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8 flex items-center justify-center">
      <Card className="w-full max-w-md p-6 border-2 border-primary/20 shadow-xl">
        <h1 className="text-2xl font-bold mb-1">DeliveryPool</h1>
        <p className="text-muted-foreground mb-6">Iniciá sesión con tu cuenta de comercio o administración.</p>

        {info && (
          <p className="mb-4 text-sm text-foreground rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
            {info}
          </p>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <input
            type="email"
            value={email}
            onChange={(e) => dispatch({ type: "set_email", email: e.target.value })}
            placeholder="Email"
            className="w-full px-3 py-2 border rounded-md bg-background"
            required
            autoComplete="email"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => dispatch({ type: "set_password", password: e.target.value })}
            placeholder="Contraseña"
            className="w-full px-3 py-2 border rounded-md bg-background"
            required
            minLength={6}
            autoComplete="current-password"
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Entrando..." : "Iniciar sesión"}
          </Button>
        </form>

        <p className="mt-6 text-sm text-muted-foreground">
          ¿Todavía no confirmaste el correo? Revisá la bandeja o{" "}
          <Link href="/verify-email" className="text-primary hover:underline">
            esta ayuda
          </Link>
          .
        </p>
        <p className="mt-2 text-sm">
          <Link href="/register" className="text-primary font-medium hover:underline">
            Registrar mi comercio
          </Link>
        </p>
        <p className="mt-2 text-sm">
          <Link href="/register/admin" className="text-primary font-medium hover:underline">
            Registrar administrador
          </Link>
        </p>
      </Card>
    </main>
  )
}
