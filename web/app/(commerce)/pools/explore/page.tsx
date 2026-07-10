"use client"

import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { PageHeader } from "@/components/PageHeader"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import { useSafeBack } from "@/lib/use-safe-back"
import { discoverPools, formatDiscoveryDistance, type PoolDiscoveryCard } from "@/lib/pool-discovery-api"

function ExplorePoolsInner() {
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

  const [loading, setLoading] = useState(true)
  const [pools, setPools] = useState<PoolDiscoveryCard[]>([])
  const [error, setError] = useState<string | null>(null)

  const eligibleBusinesses = useMemo(
    () => businesses.filter((b) => !b.pool_id),
    [businesses],
  )

  const businessId = useMemo(() => {
    if (eligibleBusinesses.length === 0) return undefined
    if (eligibleBusinesses.length === 1) return eligibleBusinesses[0].id
    const picked = eligibleBusinesses.find((b) => b.id === selectedBusinessId)
    return picked?.id ?? eligibleBusinesses[0]?.id
  }, [eligibleBusinesses, selectedBusinessId])

  const load = useCallback(async () => {
    if (businessId == null) {
      setPools([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const list = await discoverPools(authFetch, businessId)
      setPools(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los pools")
      setPools([])
    } finally {
      setLoading(false)
    }
  }, [authFetch, businessId])

  useEffect(() => {
    if (!shellLoading) void load()
  }, [shellLoading, load])

  if (shellLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Cargando…
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/20">
      <CommerceAppHeader userEmail={userEmail} onSignOut={() => void handleSignOut()} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
        <PageHeader
          title="Explorar pools"
          description="Pools cooperativos cercanos a tu comercio, ordenados por distancia."
          backHref={goBack.href}
          backLabel={goBack.label}
        />

        {eligibleBusinesses.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">
            Todos tus comercios ya pertenecen a un pool.
          </Card>
        ) : (
          <>
            {eligibleBusinesses.length > 1 && (
              <div className="space-y-2">
                <Label>Comercio solicitante</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={businessId ?? ""}
                  onChange={(e) => setSelectedBusinessId(Number(e.target.value))}
                >
                  {eligibleBusinesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {error && (
              <Card className="border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                {error}
              </Card>
            )}

            {loading ? (
              <p className="text-center text-muted-foreground">Buscando pools…</p>
            ) : pools.length === 0 ? (
              <Card className="p-6 text-center text-sm text-muted-foreground">
                No hay pools con cupo en tu zona. Verificá la dirección del comercio o pedí una invitación.
              </Card>
            ) : (
              <ul className="space-y-3">
                {pools.map((pool) => {
                  const disabled = !pool.has_capacity || !pool.open_for_requests
                  const status = pool.my_request?.status
                  return (
                    <li key={pool.pool_id}>
                      <Card
                        className={`p-4 ${disabled && !status ? "opacity-60" : ""}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h2 className="font-bold">{pool.name}</h2>
                            <p className="text-sm text-muted-foreground">
                              {formatDiscoveryDistance(pool.distance_meters)} · $
                              {Number(pool.hourly_rate ?? 0).toFixed(0)}/h
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Comercios {pool.member_counts.businesses}
                              {pool.capacity.max_businesses != null
                                ? ` / ${pool.capacity.max_businesses}`
                                : ""}
                            </p>
                          </div>
                          {status ? (
                            <Badge>{status}</Badge>
                          ) : disabled ? (
                            <Badge variant="secondary">Sin cupo</Badge>
                          ) : (
                            <Badge variant="outline">Cupos disponibles</Badge>
                          )}
                        </div>
                        <Button
                          className="mt-3"
                          size="sm"
                          variant={disabled && !status ? "outline" : "default"}
                          disabled={disabled && !status}
                          asChild
                        >
                          <Link href={`/pools/explore/${pool.pool_id}?businessId=${businessId ?? ""}`}>
                            Ver detalle
                          </Link>
                        </Button>
                      </Card>
                    </li>
                  )
                })}
              </ul>
            )}

            <p className="text-center text-xs text-muted-foreground">
              ¿Tenés invitación?{" "}
              <Link href="/pools/join" className="text-primary underline">
                Unirse con token
              </Link>
            </p>
          </>
        )}
      </main>
    </div>
  )
}

export default function ExplorePoolsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-muted-foreground">
          Cargando…
        </div>
      }
    >
      <ExplorePoolsInner />
    </Suspense>
  )
}
