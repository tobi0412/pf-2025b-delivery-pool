"use client"

import { Suspense, useCallback, useEffect, useReducer } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { PageHeader } from "@/components/PageHeader"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import { useSafeBack } from "@/lib/use-safe-back"
import { createJoinRequest } from "@/lib/pool-discovery-api"
import {
  explorePoolDetailReducer,
  initialExplorePoolDetailState,
} from "./explore-pool-detail-state"

type PoolInfo = { id: number; name: string }

function ExplorePoolDetailContent({ poolId }: { poolId: number }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const goBack = useSafeBack("/pools/explore")
  const businessIdParam = searchParams.get("businessId")
  const businessId = businessIdParam ? Number(businessIdParam) : undefined

  const {
    loading: shellLoading,
    userEmail,
    handleSignOut,
    authFetch,
  } = useCommerceAppShell()

  const [state, dispatch] = useReducer(explorePoolDetailReducer, initialExplorePoolDetailState)
  const { loading, poolName, terms, termsAccepted, message, busy, error } = state

  const load = useCallback(async () => {
    dispatch({ type: "load_start" })
    try {
      const [poolRes, termsRes] = await Promise.all([
        authFetch(`/api/pools/${poolId}`),
        authFetch(`/api/pools/${poolId}/terms`),
      ])
      if (!poolRes.ok) throw new Error(await poolRes.text())
      const pool: PoolInfo = await poolRes.json()
      dispatch({
        type: "load_success",
        poolName: pool.name,
        terms: termsRes.ok ? await termsRes.json() : null,
      })
    } catch (e) {
      dispatch({
        type: "load_error",
        error: e instanceof Error ? e.message : "No se pudo cargar el pool",
      })
    } finally {
      dispatch({ type: "load_end" })
    }
  }, [authFetch, poolId])

  useEffect(() => {
    if (!shellLoading) void load()
  }, [shellLoading, load])

  const submit = async () => {
    if (!terms?.terms_version || !termsAccepted) {
      dispatch({ type: "set_error", error: "Debés aceptar el reglamento del pool." })
      return
    }
    dispatch({ type: "submit_start" })
    try {
      const result = await createJoinRequest(authFetch, poolId, {
        message: message.trim() || undefined,
        terms_version: terms.terms_version,
        terms_accepted: true,
        business_id: businessId,
      })
      if (result.status === "AUTO_REJECTED") {
        dispatch({ type: "set_error", error: "Este pool no tiene cupos disponibles ahora." })
      } else {
        router.replace("/pools")
      }
    } catch (e) {
      dispatch({
        type: "set_error",
        error: e instanceof Error ? e.message : "No se pudo enviar la solicitud",
      })
    } finally {
      dispatch({ type: "submit_end" })
    }
  }

  if (shellLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Cargando…
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      <CommerceAppHeader userEmail={userEmail} onSignOut={() => void handleSignOut()} />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
        <PageHeader
          title={poolName || `Pool #${poolId}`}
          description="Enviá una solicitud de ingreso al administrador del pool."
          backHref={goBack.href}
          backLabel={goBack.label}
        />
        <Card className="space-y-4 p-6">
          {terms?.terms_text && (
            <div className="max-h-48 overflow-y-auto rounded-md border p-3 text-sm text-muted-foreground">
              {terms.terms_text}
            </div>
          )}
          <div className="flex items-center gap-2">
            <Checkbox
              id="terms"
              checked={termsAccepted}
              onCheckedChange={(v) => dispatch({ type: "set_terms_accepted", termsAccepted: v === true })}
            />
            <Label htmlFor="terms">Acepto el reglamento del pool</Label>
          </div>
          <div className="space-y-2">
            <Label htmlFor="message">Mensaje opcional</Label>
            <Textarea
              id="message"
              value={message}
              onChange={(e) => dispatch({ type: "set_message", message: e.target.value })}
              placeholder="Contanos brevemente sobre tu comercio"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="button" disabled={busy} onClick={() => void submit()}>
            {busy ? "Enviando…" : "Solicitar ingreso"}
          </Button>
        </Card>
      </main>
    </div>
  )
}

export default function ExplorePoolDetailPage({
  params,
}: {
  params: { poolId: string }
}) {
  const poolId = Number(params.poolId)
  if (!Number.isFinite(poolId)) {
    return <p className="p-8 text-center text-muted-foreground">Pool inválido.</p>
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-muted-foreground">
          Cargando…
        </div>
      }
    >
      <ExplorePoolDetailContent poolId={poolId} />
    </Suspense>
  )
}
