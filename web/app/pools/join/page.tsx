"use client"

import { Suspense, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { PageHeader } from "@/components/PageHeader"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import { useSafeBack } from "@/lib/use-safe-back"

type PoolTerms = { pool_id: number; terms_version: string; terms_text: string | null }

function JoinPoolInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const goBack = useSafeBack("/pools")
  const {
    loading: shellLoading,
    userEmail,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
    authFetch,
  } = useCommerceAppShell()

  const [token, setToken] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [terms, setTerms] = useState<PoolTerms | null>(null)
  const [termsAccepted, setTermsAccepted] = useState(false)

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

  const submit = async () => {
    if (!token.trim()) {
      setError("Pegá el token de la invitación.")
      return
    }
    if (terms?.terms_version && !termsAccepted) {
      setError("Debés aceptar el reglamento del pool.")
      return
    }
    const bizId = businesses.length === 1 ? businesses[0].id : selectedBusinessId
    if (businesses.length > 1 && !bizId) {
      setError("Elegí qué comercio se une al pool.")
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
      if (bizId) body.business_id = bizId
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

  if (shellLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background">
        <p className="text-muted-foreground">Cargando…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
      <CommerceAppHeader
        email={userEmail}
        businesses={businesses}
        selectedBusinessId={selectedBusinessId}
        onBusinessChange={setSelectedBusinessId}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto max-w-md space-y-8 px-4 py-6 pb-16 md:px-8">
        <PageHeader
          title="Unirse a un pool"
          description="Pegá el token que te pasó el administrador del pool (o abrí el enlace de invitación)."
          onBack={goBack}
        />

        <Card className="space-y-4 border-2 border-primary/20 p-6 shadow-xl">
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="space-y-2">
            <Label htmlFor="tok">Token</Label>
            <Input id="tok" value={token} onChange={(e) => setToken(e.target.value)} placeholder="token…" />
          </div>
          {terms?.terms_text && (
            <div className="max-h-48 space-y-2 overflow-y-auto whitespace-pre-wrap rounded-md border p-3 text-xs">
              {terms.terms_text}
            </div>
          )}
          {terms?.terms_version && (
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <Checkbox checked={termsAccepted} onCheckedChange={(v) => setTermsAccepted(v === true)} />
              <span>Acepto el reglamento del pool (versión {terms.terms_version})</span>
            </label>
          )}
          <Button className="w-full font-bold shadow-lg" onClick={() => void submit()} disabled={busy}>
            Unirse al pool
          </Button>
        </Card>
      </main>
    </div>
  )
}

export default function JoinPoolPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background">
          <p className="text-muted-foreground">Cargando…</p>
        </div>
      }
    >
      <JoinPoolInner />
    </Suspense>
  )
}
