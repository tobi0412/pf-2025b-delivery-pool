"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { AlertCircle, Check, Copy, ExternalLink, Smartphone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

function copyText(value: string, onCopied: () => void) {
  if (!value) return
  const textarea = document.createElement("textarea")
  textarea.value = value
  textarea.setAttribute("readonly", "")
  textarea.style.position = "fixed"
  textarea.style.left = "-9999px"
  textarea.style.top = "0"
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  try {
    document.execCommand("copy")
    onCopied()
  } finally {
    document.body.removeChild(textarea)
  }
}

function invitationQuery(poolId: string, token: string) {
  return `poolId=${encodeURIComponent(poolId)}&token=${encodeURIComponent(token)}`
}

function defaultExpoJoinBaseUrl() {
  if (typeof window === "undefined") return ""
  const host = window.location.hostname
  if (!host) return ""
  return `exp://${host}:8081/--/join-pool`
}

export default function RiderJoinClient() {
  const params = useSearchParams()
  const poolId = params.get("poolId") || params.get("pool_id") || ""
  const token = params.get("token") || ""
  const [copied, setCopied] = useState<"link" | "token" | null>(null)

  const installedAppLink = useMemo(() => {
    if (!poolId || !token) return ""
    return `deliverypool://join-pool?${invitationQuery(poolId, token)}`
  }, [poolId, token])

  const developmentAppLink = useMemo(() => {
    if (!poolId || !token) return ""
    const configured = process.env.NEXT_PUBLIC_EXPO_JOIN_BASE_URL?.replace(/\/$/, "")
    const base = configured || defaultExpoJoinBaseUrl()
    if (!base) return ""
    const separator = base.includes("?") ? "&" : "?"
    return `${base}${separator}${invitationQuery(poolId, token)}`
  }, [poolId, token])

  const appLink = developmentAppLink || installedAppLink

  useEffect(() => {
    if (!appLink) return
    const timeout = window.setTimeout(() => {
      window.location.href = appLink
    }, 450)
    return () => window.clearTimeout(timeout)
  }, [appLink])

  const currentUrl = typeof window !== "undefined" ? window.location.href : ""

  if (!poolId || !token) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background px-4 py-10">
        <Card className="w-full max-w-lg space-y-4 border-2 border-destructive/20 p-6 shadow-xl">
          <div className="flex items-center gap-3 text-destructive">
            <AlertCircle className="h-6 w-6" />
            <h1 className="text-xl font-bold">Invitación incompleta</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            El enlace de invitación no tiene pool o token. Pedile al administrador del pool que genere una
            nueva invitación para repartidor.
          </p>
          <Button asChild>
            <Link href="/">Ir al inicio</Link>
          </Button>
        </Card>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background px-4 py-10">
      <Card className="w-full max-w-xl space-y-6 border-2 border-primary/15 p-6 shadow-xl">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Smartphone className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold">Unite al pool como repartidor</h1>
          <p className="text-sm text-muted-foreground">
            Estamos abriendo DeliveryPool Repartidor con tu invitación.
          </p>
        </div>

        <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
          Si la app no se abre sola, tocá “Abrir app”. Si seguís en el navegador, abrí la app manualmente
          y pegá el código de invitación.
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Button asChild className="font-bold">
            <a href={appLink}>
              <ExternalLink className="h-4 w-4" />
              Abrir app
            </a>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="font-semibold"
            onClick={() => copyText(currentUrl, () => setCopied("link"))}
          >
            {copied === "link" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            Copiar enlace
          </Button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Token manual</p>
          <div className="flex items-center gap-2 rounded-lg border bg-background p-3">
            <code className="min-w-0 flex-1 break-all text-xs text-muted-foreground">{token}</code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => copyText(token, () => setCopied("token"))}
            >
              {copied === "token" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              Copiar
            </Button>
          </div>
        </div>

        <ol className="space-y-2 rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          <li>1. Abrí DeliveryPool Repartidor en el celular.</li>
          <li>2. Iniciá sesión con tu usuario de repartidor.</li>
          <li>3. Si no entró automáticamente, pegá este código en el flujo de invitación.</li>
          <li>4. Aceptá términos, elegí turnos y confirmá la unión al pool.</li>
        </ol>
      </Card>
    </main>
  )
}
