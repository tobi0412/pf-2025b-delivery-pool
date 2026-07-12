"use client"

import { useEffect, useReducer, useState } from "react"
import Link from "next/link"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  Package,
  Search,
  TrendingUp,
} from "lucide-react"
import {
  ACTIVE_ORDER_STATUSES,
  getStatusLabel,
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
import { CommercePageFrame } from "@/components/commerce/CommercePageFrame"
import {
  CommerceAlert,
  CommerceHero,
  CommerceStat,
  commercePanelClass,
} from "@/components/commerce/commerce-ui"
import { HistoryOrderCard, type HistoryOrder } from "@/components/commerce/HistoryOrderCard"
import { useCommerceAppShell } from "@/lib/use-commerce-app-shell"
import { cn } from "@/lib/utils"
import {
  initialOrderHistoryPageState,
  orderHistoryPageReducer,
  type SortOption,
  type StatusFilter,
} from "./order-history-page-state"

type OrderPageResponse = {
  content: HistoryOrder[]
  total_elements: number
  page: number
  size: number
  total_pages: number
}

const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300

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
      return "No hay pedidos entregados con este filtro."
    case "cancelled":
      return "No hay pedidos cancelados."
    case "active":
      return "No hay pedidos en curso."
    case "all":
      return "No hay pedidos registrados para este comercio."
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
    default: {
      const _exhaustive: never = sort
      return _exhaustive
    }
  }
}

export default function OrderHistoryPage() {
  const {
    loading: shellLoading,
    userEmail,
    businesses,
    selectedBusinessId,
    setSelectedBusinessId,
    handleSignOut,
    authFetch,
  } = useCommerceAppShell()

  const [state, dispatch] = useReducer(orderHistoryPageReducer, initialOrderHistoryPageState)
  const { ordersLoading, error, orders, statusFilter, sort, search, page, totalPages, totalElements } = state
  const [searchInput, setSearchInput] = useState("")

  useEffect(() => {
    dispatch({ type: "reset_for_business" })
  }, [selectedBusinessId])

  useEffect(() => {
    const handle = window.setTimeout(() => {
      dispatch({ type: "set_search", search: searchInput })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [searchInput])

  useEffect(() => {
    if (shellLoading || selectedBusinessId <= 0) return

    const controller = new AbortController()
    const loadOrders = async () => {
      dispatch({ type: "set_orders_loading", ordersLoading: true })
      dispatch({ type: "set_error", error: null })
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
        const q = search.trim()
        if (q) {
          params.set("q", q)
        }
        const res = await authFetch(`/api/orders/page?${params.toString()}`, {
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        if (!res.ok) {
          dispatch({ type: "load_failure", error: await res.text() })
          return
        }
        const data = (await res.json()) as OrderPageResponse
        if (controller.signal.aborted) return
        dispatch({
          type: "load_success",
          orders: Array.isArray(data.content) ? data.content : [],
          totalPages: data.total_pages ?? 0,
          totalElements: data.total_elements ?? 0,
        })
      } catch (e) {
        if (controller.signal.aborted || (e instanceof DOMException && e.name === "AbortError")) {
          return
        }
        dispatch({
          type: "load_failure",
          error: e instanceof Error ? e.message : "Error al cargar pedidos",
        })
      } finally {
        if (!controller.signal.aborted) {
          dispatch({ type: "set_orders_loading", ordersLoading: false })
        }
      }
    }
    void loadOrders()
    return () => controller.abort()
  }, [authFetch, shellLoading, selectedBusinessId, statusFilter, sort, page, search])

  const filterLabel = STATUS_FILTERS.find((f) => f.id === statusFilter)?.label ?? "Pedidos"
  const hasSearch = search.trim().length > 0

  if (shellLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-muted/30 to-background">
        <p className="text-sm text-muted-foreground">Cargando historial…</p>
      </div>
    )
  }

  return (
    <CommercePageFrame
      email={userEmail}
      businesses={businesses}
      selectedBusinessId={selectedBusinessId}
      onBusinessChange={setSelectedBusinessId}
      onSignOut={handleSignOut}
      maxWidth="6xl"
    >
      <CommerceHero eyebrow="Registro" title="Historial de pedidos" />

      <div className="flex flex-wrap gap-3">
        <CommerceStat
          icon={Package}
          label="En esta vista"
          value={totalElements}
          hint={hasSearch ? `${filterLabel} · búsqueda` : filterLabel}
        />
        <CommerceStat
          icon={TrendingUp}
          label="Página"
          value={totalPages > 0 ? `${page + 1} / ${totalPages}` : "—"}
          hint={`${PAGE_SIZE} por página`}
        />
      </div>

      {error ? (
        <CommerceAlert variant="error">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        </CommerceAlert>
      ) : null}

      <Card
        className={cn(
          commercePanelClass,
          "flex max-h-[calc(100dvh-14rem)] min-h-[24rem] flex-col",
        )}
      >
        <div className="shrink-0 space-y-4 border-b border-border/60 p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Filter className="h-3.5 w-3.5" />
            Filtrar y ordenar
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Buscar por #, dirección, repartidor, teléfono…"
                className="border-border/60 bg-background pl-9"
              />
            </div>
            <Select
              value={sort}
              onValueChange={(value) => {
                dispatch({ type: "set_sort", sort: value as SortOption })
              }}
            >
              <SelectTrigger className="w-full border-border/60 bg-background sm:w-[11rem]">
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
                      ? "bg-primary text-primary-foreground shadow-sm ring-1 ring-primary/20"
                      : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                  onClick={() => {
                    dispatch({ type: "set_status_filter", statusFilter: option.id })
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
            <div className="px-6 py-16 text-center text-sm text-muted-foreground">
              No hay comercio seleccionado.{" "}
              <Link href="/" className="font-medium text-primary underline underline-offset-2">
                Ir a operaciones
              </Link>
            </div>
          ) : ordersLoading ? (
            <div className="px-6 py-16 text-center text-sm text-muted-foreground">Cargando…</div>
          ) : orders.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Package className="mx-auto h-10 w-10 text-muted-foreground/50" />
              <p className="mt-3 font-semibold text-foreground">
                {hasSearch ? "Sin coincidencias" : "Nada por acá"}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                {hasSearch ? "Probá otro término." : emptyMessageForFilter(statusFilter)}
              </p>
              {hasSearch ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setSearchInput("")
                    dispatch({ type: "set_search", search: "" })
                  }}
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
                    dispatch({ type: "set_status_filter", statusFilter: "delivered" })
                  }}
                >
                  Ver entregados
                </Button>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {orders.map((order) => (
                <HistoryOrderCard
                  key={order.id}
                  order={order}
                  showBusiness={businesses.length > 1}
                />
              ))}
            </ul>
          )}
        </div>

        {(totalPages > 1 || totalElements > 0) && selectedBusinessId > 0 && !ordersLoading ? (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-4 py-3 sm:px-5">
            <p className="text-xs text-muted-foreground">
              {totalElements} pedido{totalElements === 1 ? "" : "s"}
              {hasSearch ? " · con búsqueda" : null}
            </p>
            {totalPages > 1 ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-8 w-8"
                  disabled={page <= 0}
                  onClick={() => dispatch({ type: "set_page", page: Math.max(0, page - 1) })}
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-[3rem] text-center text-xs font-medium text-muted-foreground">
                  {page + 1}/{totalPages}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-8 w-8"
                  disabled={page >= totalPages - 1}
                  onClick={() => dispatch({ type: "set_page", page: page + 1 })}
                  aria-label="Página siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>
    </CommercePageFrame>
  )
}
