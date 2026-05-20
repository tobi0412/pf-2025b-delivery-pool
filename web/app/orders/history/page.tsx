"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  History,
  MapPin,
  Package,
  Phone,
  Store,
  Truck,
} from "lucide-react"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { apiFetch } from "@/lib/api-client"
import { isRiderAccount } from "@/lib/auth-roles"
import {
  formatOrderCurrency,
  formatOrderDate,
  getStatusBadgeColor,
  getStatusLabel,
  type OrderStatus,
} from "@/lib/order-display"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { CommerceAppNav } from "@/components/CommerceAppNav"
import { UserAccountMenu } from "@/components/UserAccountMenu"

const API_BASE =
  typeof window !== "undefined"
    ? (window as unknown as { __DELIVERY_API_BASE_URL?: string }).__DELIVERY_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080"
    : "http://localhost:8080"

type BusinessRow = {
  id: number
  name: string
  address: string
  pool_id?: number | null
}

type OrderRow = {
  id: number
  description: string
  destination_address: string
  status: OrderStatus
  business: { id: number; name: string }
  rider: { id: number; name: string } | null
  amount: number
  creation_date: string
  notes: string | null
  client_phone?: string
  payment_method?: string
}

type HistoryFilter = "finished" | "all"

type OrderPageResponse = {
  content: OrderRow[]
  total_elements: number
  page: number
  size: number
  total_pages: number
}

const PAGE_SIZE = 20

export default function OrderHistoryPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [businesses, setBusinesses] = useState<BusinessRow[]>([])
  const [selectedBusinessId, setSelectedBusinessId] = useState<number>(0)
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [filter, setFilter] = useState<HistoryFilter>("finished")
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)

  const authFetch = useCallback((path: string, init?: RequestInit) => apiFetch(path, init, { baseUrl: API_BASE }), [])

  const handleSignOut = async () => {
    const sb = getSupabaseBrowserClient()
    if (!sb) return
    await sb.auth.signOut()
    router.replace("/login")
  }

  useEffect(() => {
    const run = async () => {
      const sb = getSupabaseBrowserClient()
      if (!sb) {
        setLoading(false)
        return
      }
      const { data } = await sb.auth.getSession()
      if (!data.session) {
        router.replace("/login")
        return
      }
      if (isRiderAccount(data.session.user)) {
        router.replace("/")
        return
      }
      setUserEmail(data.session.user.email ?? null)

      const res = await authFetch("/api/businesses")
      if (!res.ok) {
        setError(await res.text())
        setLoading(false)
        return
      }
      const list: BusinessRow[] = await res.json()
      const bizList = Array.isArray(list) ? list : []
      setBusinesses(bizList)
      if (bizList.length === 1) {
        setSelectedBusinessId(bizList[0].id)
      } else if (bizList.length > 1) {
        setSelectedBusinessId(bizList[0].id)
      }
      setLoading(false)
    }
    void run()
  }, [authFetch, router])

  useEffect(() => {
    if (loading || selectedBusinessId <= 0) return

    const loadOrders = async () => {
      setOrdersLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({
          businessId: String(selectedBusinessId),
          page: String(page),
          size: String(PAGE_SIZE),
        })
        if (filter === "finished") {
          params.set("statuses", "DELIVERED,CANCELLED")
        }
        const res = await authFetch(`/api/orders/page?${params.toString()}`)
        if (!res.ok) {
          setError(await res.text())
          setOrders([])
          setTotalPages(0)
          setTotalElements(0)
          return
        }
        const data = (await res.json()) as OrderPageResponse
        setOrders(Array.isArray(data.content) ? data.content : [])
        setTotalPages(data.total_pages ?? 0)
        setTotalElements(data.total_elements ?? 0)
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al cargar pedidos")
        setOrders([])
        setTotalPages(0)
        setTotalElements(0)
      } finally {
        setOrdersLoading(false)
      }
    }
    void loadOrders()
  }, [authFetch, loading, selectedBusinessId, filter, page])

  const commerceLabel =
    businesses.length === 1
      ? businesses[0].name
      : businesses.find((b) => b.id === selectedBusinessId)?.name

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30">
        <p className="text-sm text-muted-foreground">Cargando historial…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/30">
      <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-md">
        <div className="mx-auto max-w-4xl px-4 py-3 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <Button variant="ghost" size="sm" className="-ml-2 w-fit gap-2 text-muted-foreground" asChild>
                <Link href="/">
                  <ArrowLeft className="h-4 w-4" />
                  Volver al panel
                </Link>
              </Button>
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary shadow-md">
                  <Truck className="h-5 w-5 text-primary-foreground" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold tracking-tight">Historial de pedidos</p>
                  {commerceLabel ? (
                    <p className="truncate text-xs text-muted-foreground">{commerceLabel}</p>
                  ) : null}
                </div>
              </div>
            </div>
            <nav className="flex shrink-0 items-center gap-1">
              <CommerceAppNav />
              <UserAccountMenu
                email={userEmail}
                commerceName={commerceLabel}
                onSignOut={handleSignOut}
              />
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 pb-12 md:px-8">
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-destructive">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        <Card className="border-2 border-muted/60 p-5 shadow-lg">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-primary" />
                <h1 className="text-xl font-bold text-foreground">Pedidos del comercio</h1>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Entregados, cancelados y el resto de pedidos ya cerrados o archivados.
              </p>
            </div>

            {businesses.length > 1 && (
              <div className="w-full sm:w-auto sm:min-w-[220px]">
                <label htmlFor="history-business" className="mb-1 block text-xs font-medium text-muted-foreground">
                  Comercio
                </label>
                <select
                  id="history-business"
                  value={selectedBusinessId || ""}
                  onChange={(e) => {
                    setSelectedBusinessId(Number(e.target.value))
                    setPage(0)
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={
                filter === "finished"
                  ? "border-border bg-muted font-medium text-foreground shadow-sm"
                  : "text-muted-foreground"
              }
              onClick={() => {
                setFilter("finished")
                setPage(0)
              }}
            >
              Finalizados
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={
                filter === "all"
                  ? "border-border bg-muted font-medium text-foreground shadow-sm"
                  : "text-muted-foreground"
              }
              onClick={() => {
                setFilter("all")
                setPage(0)
              }}
            >
              Todos
            </Button>
          </div>

          {selectedBusinessId <= 0 ? (
            <p className="py-12 text-center text-muted-foreground">
              No hay comercio seleccionado.{" "}
              <Link href="/" className="font-medium text-primary underline underline-offset-2">
                Ir al panel
              </Link>
            </p>
          ) : ordersLoading ? (
            <p className="py-12 text-center text-muted-foreground">Cargando pedidos…</p>
          ) : orders.length === 0 ? (
            <p className="py-12 text-center text-muted-foreground">
              {filter === "finished"
                ? "No hay pedidos entregados ni cancelados para este comercio."
                : "No hay pedidos registrados para este comercio."}
            </p>
          ) : (
            <>
            <ul className="space-y-3">
              {orders.map((order) => (
                <li
                  key={order.id}
                  className="rounded-lg border-2 border-muted/50 bg-muted/20 p-4 transition-colors hover:border-primary/30"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-muted-foreground">#{order.id}</span>
                        <span
                          className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${getStatusBadgeColor(order.status)}`}
                        >
                          {getStatusLabel(order.status)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatOrderDate(order.creation_date)}
                        </span>
                      </div>
                      <p className="truncate font-semibold text-foreground">{order.description}</p>
                      <div className="flex items-start gap-2 text-sm text-muted-foreground">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                        <p>{order.destination_address}</p>
                      </div>
                      {businesses.length > 1 && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Store className="h-4 w-4 shrink-0" />
                          <p>{order.business.name}</p>
                        </div>
                      )}
                      {order.rider && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Truck className="h-4 w-4 shrink-0" />
                          <p>{order.rider.name}</p>
                        </div>
                      )}
                      {order.client_phone && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Phone className="h-4 w-4 shrink-0" />
                          <p>{order.client_phone}</p>
                        </div>
                      )}
                      {order.notes && (
                        <p className="border-t border-muted/40 pt-2 text-xs text-muted-foreground">
                          <span className="font-medium">Notas:</span> {order.notes}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-lg font-bold text-primary">{formatOrderCurrency(order.amount)}</p>
                      {order.payment_method && (
                        <p className="mt-1 text-xs text-muted-foreground">{order.payment_method}</p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {totalPages > 1 && (
              <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
                <p className="text-sm text-muted-foreground">
                  {totalElements} pedido{totalElements === 1 ? "" : "s"} · Página {page + 1} de {totalPages}
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={ordersLoading || page <= 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={ordersLoading || page >= totalPages - 1}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
            </>
          )}

          <p className="mt-6 text-center text-xs text-muted-foreground">
            <Package className="mr-1 inline h-3.5 w-3.5" />
            Los pedidos en curso están en el{" "}
            <Link href="/" className="font-medium text-primary underline underline-offset-2">
              panel principal
            </Link>
            .
          </p>
        </Card>
      </main>
    </div>
  )
}
