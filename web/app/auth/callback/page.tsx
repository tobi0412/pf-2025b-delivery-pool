"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { isRiderAccount } from "@/lib/auth-roles"

function AuthCallbackInner() {
  const searchParams = useSearchParams()
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading")
  const [message, setMessage] = useState("")
  const [isRider, setIsRider] = useState(false)

  useEffect(() => {
    const run = async () => {
      const sb = getSupabaseBrowserClient()
      if (!sb) {
        setStatus("error")
        setMessage("Falta configurar Supabase en la web (NEXT_PUBLIC_SUPABASE_*).")
        return
      }

      try {
        const code = searchParams.get("code")
        if (code) {
          const { error } = await sb.auth.exchangeCodeForSession(code)
          if (error) throw error
        } else if (typeof window !== "undefined" && window.location.hash) {
          const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""))
          const access_token = hash.get("access_token")
          const refresh_token = hash.get("refresh_token")
          if (access_token && refresh_token) {
            const { error } = await sb.auth.setSession({ access_token, refresh_token })
            if (error) throw error
          }
        }

        const { data, error } = await sb.auth.getSession()
        if (error) throw error
        if (!data.session) {
          setStatus("error")
          setMessage(
            "No se pudo confirmar el email con este enlace. Reenviá el correo o contactá al administrador.",
          )
          return
        }

        const rider = isRiderAccount(data.session.user)
        setIsRider(rider)
        setStatus("ok")
        setMessage(
          rider
            ? "Tu email quedó confirmado. Abrí la app DeliveryPool en el teléfono e iniciá sesión."
            : "Tu email quedó confirmado. Ya podés iniciar sesión en el panel web.",
        )
      } catch (e) {
        setStatus("error")
        setMessage(e instanceof Error ? e.message : "Error al confirmar el email")
      }
    }

    void run()
  }, [searchParams])

  return (
    <Card className="w-full max-w-md p-6 border-2 border-primary/20 shadow-xl">
      <h1 className="text-2xl font-bold mb-2">
        {status === "loading" ? "Confirmando..." : status === "ok" ? "¡Listo!" : "No se pudo confirmar"}
      </h1>
      <p className="text-muted-foreground mb-6">
        {status === "loading" ? "Procesando el enlace de verificación..." : message}
      </p>
      {status === "ok" && (
        <motionlessActions isRider={isRider} />
      )}
      {status === "error" && (
        <div className="flex flex-col gap-2">
          <Button asChild variant="outline">
            <Link href="/verify-email">Reenviar confirmación</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/login">Ir a login web</Link>
          </Button>
        </motionlessActions>
      )}
    </Card>
  )
}

function motionlessActions({ isRider }: { isRider: boolean }) {
  if (isRider) {
    return (
      <p className="text-sm text-muted-foreground">
        Volvé a <strong>Expo Go</strong> → Iniciar sesión con el mismo email y contraseña del registro.
      </p>
    )
  }
  return (
    <Button asChild className="w-full">
      <Link href="/login">Iniciar sesión</Link>
    </Button>
  )
}

export default function AuthCallbackPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8 flex items-center justify-center">
      <Suspense
        fallback={
          <Card className="w-full max-w-md p-6">
            <p className="text-muted-foreground">Cargando...</p>
          </Card>
        }
      >
        <AuthCallbackInner />
      </Suspense>
    </main>
  )
}
