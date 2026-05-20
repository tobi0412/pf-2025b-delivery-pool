"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Package,
  Phone,
  Search,
  Store,
  Truck,
} from "lucide-react"
import {
  ACTIVE_ORDER_STATUSES,
  formatOrderCurrency,
  formatOrderDate,
  getStatusBadgeColor,
  getStatusLabel,
  type OrderStatus,
} from "@/lib/order-display"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { PageHeader } from "@/components/PageHeader"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import { useSafeBack } from "@/lib/use-safe-back"
import { cn } from "@/lib/utils"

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

type StatusFilter =
  | "delivered"
  | "cancelled"
  | "active"
  | "all"
  | OrderStatus

type SortOption = "date_desc" | "date_asc" | "amount_desc" | "amount_asc"

type OrderPageResponse = {
  content: OrderRow[]
  total_elements: number
  page: number
  size: number
  total_pages: number
}

const PAGE_SIZE = 20

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "delivered", label: "Entregados" },
  { id: "active", label: "En curso" },
  { id: "cancelled", label: "Cancelados" },
  { id: "PENDING", label: "Preparación" },
  { id: "READY", label: "Listo" },
  { id: "ASSIGNED", label: "Asignado" },
  { id: "IN_TRAVEL", label: "En camino" },
  { id: "all", label: "Todos" },
]

const SORT_OPTIONS: { id: SortOption; label: string }[] = [
  { id: "date_desc", label: "Más recientes" },
  { id: "date_asc", label: "Más antiguos" },
  { id: "amount_desc", label: "Mayor monto" },
  { id: "amount_asc", label: "Menor monto" },
]

function statusesForFilter(filter: StatusFilter): string | null {
  switch (filter) {
    case "delivered":
      return "DELIVERED"
    case "cancelled":
      return "CANCELLED"
    case "active":
      return ACTIVE_ORDER_STATUSES.join(",")
    case "all":
      return null
    default:
      return filter
  }
}

function emptyMessageForFilter(filter: StatusFilter): string {
  switch (filter) {
    case "delivered":
      return "No hay pedidos entregados."
    case "cancelled":
      return "No hay pedidos cancelados."
    case "active":
      return "No hay pedidos en curso."
    case "all":
      return "No hay pedidos registrados."
    default:
      return `No hay pedidos en estado «${getStatusLabel(filter)}».`
  }
}

function sortParamsForOption(sort: SortOption): { sortBy: string; sortDir: string } {
  switch (sort) {
    case "date_desc":
      return { sortBy: "creation_date", sortDir: "desc" }
    case "date_asc":
      return { sortBy: "creation_date", sortDir: "asc" }
    case "amount_desc":
      return { sortBy: "amount", sortDir: "desc" }
    case "amount_asc":
      return { sortBy: "amount", sortDir: "asc" }
  }
}

function matchesSearch(order: OrderRow, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const haystack = [
    String(order.id),
    order.description,
    order.destination_address,
    order.rider?.name ?? "",
    order.client_phone ?? "",
    order.notes ?? "",
  ]
    .join(" ")
    .toLowerCase()
  return haystack.includes(q)
}

function HistoryOrderRow({
  order,
  showBusiness,
}: {
  order: OrderRow
  showBusiness: boolean
}) {
  const extras = [
    showBusiness ? { icon: Store, text: order.business.name } : null,
    order.rider ? { icon: Truck, text: order.rider.name } : null,
    order.client_phone ? { icon: Phone, text: order.client_phone } : null,
  ].filter(Boolean) as { icon: typeof Store; text: string }[]

  return (
    <li className="px-4 py-4 transition-colors hover:bg-muted/20 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-bold text-foreground">{order.description}</p>
            <span
              className={cn(
                "inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                getStatusBadgeColor(order.status),
              )}
            >
              {getStatusLabel(order.status)}
            </span>
          </div>

          <p className="text-xs text-muted-foreground">
            #{order.id} · {formatOrderDate(order.creation_date)}
          </p>

          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="line-clamp-2">{order.destination_address}</span>
          </p>

          {extras.length > 0 ? (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {extras.map(({ icon: Icon, text }) => (
                <span key={text} className="inline-flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {text}
                </span>
              ))}
            </div>
          ) : null}

          {order.notes ? (
            <p className="text-xs text-muted-foreground line-clamp-2">{order.notes}</p>
          ) : null}
        </div>

        <div className="shrink-0 text-right">
          <p className="text-lg font-bold text-primary">{formatOrderCurrency(order.amount)}</p>
          {order.payment_method ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{order.payment_method}</p>
          ) : null}
        </div>
      </div>
    </li>
  )
}

export default function OrderHistoryPage() {
  const goBack = useSafeBack("/")
  const {
    loading: shellLoading,
    userEmail,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
    authFetch,
  } = useCommerceAppShell()

  const [ordersLoading, setOrdersLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("delivered")
  const [sort, setSort] = useState<SortOption>("date_desc")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)

  useEffect(() => {
    if (shellLoading || selectedBusinessId <= 0) return

    const loadOrders = async () => {
      setOrdersLoading(true)
      setError(null)
      try {
        const { sortBy, sortDir } = sortParamsForOption(sort)
        const params = new URLSearchParams({
          businessId: String(selectedBusinessId),
          page: String(page),
          size: String(PAGE_SIZE),
          sortBy,
          sortDir,
        })
        const statuses = statusesForFilter(statusFilter)
        if (statuses) {
          params.set("statuses", statuses)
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
  }, [authFetch, shellLoading, selectedBusinessId, statusFilter, sort, page])

  const visibleOrders = useMemo(
    () => orders.filter((order) => matchesSearch(order, search)),
    [orders, search],
  )

  if (shellLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted to-background">
        <p className="text-sm text-muted-foreground">Cargando historial…</p>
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

      <main className="mx-auto max-w-4xl px-4 py-6 pb-6 md:px-8">
        <PageHeader title="Historial de pedidos" onBack={goBack} />

        {error ? (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-destructive">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-sm">{error}</p>
          </div>
        ) : null}

        <Card className="flex max-h-[calc(100dvh-10.5rem)] min-h-[22rem] flex-col overflow-hidden border-2 border-muted/60 bg-card shadow-xl">
          <div className="shrink-0 space-y-3 border-b border-border/60 bg-card p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar…"
                  className="border-border/60 bg-background pl-9"
                />
              </div>
              <Select
                value={sort}
                onValueChange={(value) => {
                  setSort(value as SortOption)
                  setPage(0)
                }}
              >
                <SelectTrigger className="w-full border-border/60 bg-background sm:w-[10.5rem]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {STATUS_FILTERS.map((option) => {
                const active = statusFilter === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={cn(
                      "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                    onClick={() => {
                      setStatusFilter(option.id)
                      setPage(0)
                    }}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
          {selectedBusinessId <= 0 ? (
            <div className="px-6 py-14 text-center text-sm text-muted-foreground">
              No hay comercio seleccionado.{" "}
              <Link href="/" className="font-medium text-primary underline underline-offset-2">
                Ir al panel
              </Link>
            </div>
          ) : ordersLoading ? (
            <div className="px-6 py-14 text-center text-sm text-muted-foreground">
              Cargando…
            </div>
          ) : visibleOrders.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <Package className="mx-auto h-9 w-9 text-muted-foreground/60" />
              <p className="mt-3 font-semibold text-foreground">
                {search.trim() ? "Sin coincidencias" : "Nada por acá"}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                {search.trim()
                  ? "Probá otro término."
                  : emptyMessageForFilter(statusFilter)}
              </p>
              {search.trim() ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => setSearch("")}
                >
                  Limpiar búsqueda
                </Button>
              ) : statusFilter !== "delivered" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setStatusFilter("delivered")
                    setPage(0)
                  }}
                >
                  Ver entregados
                </Button>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {visibleOrders.map((order) => (
                <HistoryOrderRow
                  key={order.id}
                  order={order}
                  showBusiness={businesses.length > 1}
                />
              ))}
            </ul>
          )}
          </div>

          {(totalPages > 1 || totalElements > 0) && selectedBusinessId > 0 && !ordersLoading ? (
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border/60 bg-card px-4 py-3 sm:px-5">
              <p className="text-xs text-muted-foreground">
                {totalElements} pedido{totalElements === 1 ? "" : "s"}
                {search.trim() ? ` · ${visibleOrders.length} visibles` : null}
              </p>
              {totalPages > 1 ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8"
                    disabled={page <= 0}
                    onClick={() => setPage((current) => Math.max(0, current - 1))}
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="min-w-[3rem] text-center text-xs text-muted-foreground">
                    {page + 1}/{totalPages}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8"
                    disabled={page >= totalPages - 1}
                    onClick={() => setPage((current) => current + 1)}
                    aria-label="Página siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </Card>
      </main>
    </div>
  )
}
