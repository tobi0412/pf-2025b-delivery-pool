"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isRiderAccount } from "@/lib/auth-roles"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { ArrowLeft } from "lucide-react"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

type BusinessRow = { id: number; name: string; pool_id: number | null }

type PoolTerms = { pool_id: number; terms_version: string; terms_text: string | null }

function JoinPoolInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [token, setToken] = useState("")
  const [businessId, setBusinessId] = useState<string>("")
  const [businesses, setBusinesses] = useState<BusinessRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(true)
  const [terms, setTerms] = useState<PoolTerms | null>(null)
  const [termsAccepted, setTermsAccepted] = useState(false)

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  useEffect(() => {
    const t = searchParams.get("token")
    if (t) setToken(t)
  }, [searchParams])

  useEffect(() => {
    if (!token.trim()) return
    const loadTerms = async () => {
      const res = await authFetch(`/api/pools/join-preview?token=${encodeURIComponent(token.trim())}`)
      if (res.ok) {
        const preview: PoolTerms & { pool_name?: string } = await res.json()
        setTerms({
          pool_id: preview.pool_id,
          terms_version: preview.terms_version,
          terms_text: preview.terms_text,
        })
      }
    }
    void loadTerms()
  }, [authFetch, token])

  useEffect(() => {
    const run = async () => {
      const sb = getSupabaseBrowserClient()
      const { data } = await sb!.auth.getSession()
      if (!data.session) {
        router.replace("/login")
        return
      }
      if (isRiderAccount(data.session.user)) {
        router.replace("/")
        return
      }
      const res = await authFetch("/api/businesses")
      if (res.ok) {
        const list: BusinessRow[] = await res.json()
        setBusinesses(list)
        if (list.length === 1) setBusinessId(String(list[0].id))
      }
      setChecking(false)
    }
    void run()
  }, [authFetch, router])

  const submit = async () => {
    if (!token.trim()) {
      setError("Pegá el token de la invitación.")
      return
    }
    if (terms?.terms_version && !termsAccepted) {
      setError("Debés aceptar el reglamento del pool.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      const body: {
        token: string
        business_id?: number
        terms_version?: string
        terms_accepted?: boolean
      } = { token: token.trim() }
      if (businessId) body.business_id = Number(businessId)
      if (terms?.terms_version) {
        body.terms_version = terms.terms_version
        body.terms_accepted = true
      }
      const res = await authFetch("/api/businesses/me/join-pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        setError((await res.text()) || `Error ${res.status}`)
        return
      }
      router.replace("/pools")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    } finally {
      setBusy(false)
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">Cargando…</p>
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-background via-muted to-background p-4 md:p-8">
      <div className="max-w-md mx-auto space-y-6">
        <Button variant="ghost" asChild className="gap-2">
          <Link href="/pools">
            <ArrowLeft className="h-4 w-4" />
            Pools
          </Link>
        </Button>
        <Card className="p-6 space-y-4 border-2 border-primary/20">
          <h1 className="text-xl font-bold">Unirse a un pool</h1>
          <p className="text-sm text-muted-foreground">
            Pegá el token que te pasó el administrador del pool (o abrí el enlace de invitación).
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="space-y-2">
            <Label htmlFor="tok">Token</Label>
            <Input id="tok" value={token} onChange={(e) => setToken(e.target.value)} placeholder="token…" />
          </div>
          {businesses.length > 1 && (
            <div className="space-y-2">
              <Label htmlFor="bid">Comercio</Label>
              <select
                id="bid"
                className="w-full border rounded-md px-3 py-2 bg-background"
                value={businessId}
                onChange={(e) => setBusinessId(e.target.value)}
              >
                <option value="">Elegir comercio…</option>
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {terms?.terms_text && (
            <div className="space-y-2 max-h-48 overflow-y-auto rounded-md border p-3 text-xs whitespace-pre-wrap">
              {terms.terms_text}
            </div>
          )}
          {terms?.terms_version && (
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <Checkbox checked={termsAccepted} onCheckedChange={(v) => setTermsAccepted(v === true)} />
              <span>Acepto el reglamento del pool (versión {terms.terms_version})</span>
            </label>
          )}
          <Button className="w-full" onClick={() => void submit()} disabled={busy}>
            Unirse al pool
          </Button>
        </Card>
      </div>
    </main>
  )
}

export default function JoinPoolPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <p className="text-muted-foreground">Cargando…</p>
        </div>
      }
    >
      <JoinPoolInner />
    </Suspense>
  )
}
