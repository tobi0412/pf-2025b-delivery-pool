"use client"

import { useCallback, useEffect, useState, Suspense } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"

function VerifyEmailInner() {
  const searchParams = useSearchParams()
  const emailParam = searchParams.get("email")?.trim() ?? ""
  const [email, setEmail] = useState(emailParam)
  const [msg, setMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (emailParam) setEmail(emailParam)
  }, [emailParam])

  const resend = useCallback(async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) {
      setMsg("Supabase no está configurado.")
      return
    }
    if (!email) {
      setMsg("Ingresá el email con el que te registraste.")
      return
    }
    try {
      setLoading(true)
      setMsg(null)
      const { error } = await sb.auth.resend({ type: "signup", email })
      if (error) throw error
      setMsg("Listo: si el email existe en el sistema, deberías recibir otro correo de confirmación.")
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "No se pudo reenviar el email")
    } finally {
      setLoading(false)
    }
  }, [email])

  return (
    <Card className="w-full max-w-md p-6 border-2 border-primary/20 shadow-xl">
      <h1 className="text-2xl font-bold mb-2">Confirmá tu correo</h1>
      <p className="text-muted-foreground mb-4">
        Te enviamos un enlace de verificación (si tu proyecto Supabase tiene activada la confirmación por email). Abrí el
        correo, tocá el enlace y después volvé acá para iniciar sesión.
      </p>
      <ol className="list-decimal pl-5 text-sm text-muted-foreground space-y-2 mb-6">
        <li>Revisá la bandeja de entrada y spam.</li>
        <li>Hacé clic en el enlace de confirmación.</li>
        <li>Deberías ver la página <strong>/auth/callback</strong> (no el login de comercio).</li>
        <li><strong>Comercio:</strong> iniciá sesión en el panel web.</li>
        <li><strong>Repartidor (app móvil):</strong> volvé a Expo Go e iniciá sesión ahí; no uses el login web.</li>
        <li>Si registraste el comercio antes de confirmar, al entrar en la web completamos el alta automáticamente.</li>
      </ol>

      <div className="space-y-2 mb-4">
        <label className="text-sm font-medium">Email (para reenviar confirmación)</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-3 py-2 border rounded-md bg-background text-sm"
          placeholder="tu@email.com"
        />
      </div>

      {msg && <p className="text-sm mb-4 text-foreground">{msg}</p>}

      <div className="flex flex-col gap-2">
        <Button type="button" variant="outline" onClick={resend} disabled={loading}>
          {loading ? "Enviando..." : "Reenviar email de confirmación"}
        </Button>
        <Button asChild>
          <Link href="/login">Ir a iniciar sesión</Link>
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/register">Volver al registro</Link>
        </Button>
      </div>
    </Card>
  )
}

export default function VerifyEmailPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8 flex items-center justify-center">
      <Suspense
        fallback={
          <Card className="w-full max-w-md p-6">
            <p className="text-muted-foreground">Cargando...</p>
          </Card>
        }
      >
        <VerifyEmailInner />
      </Suspense>
    </main>
  )
}
