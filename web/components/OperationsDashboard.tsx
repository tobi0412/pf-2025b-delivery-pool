"use client"

import { useCallback, useEffect, useEffectEvent, useReducer } from "react"
import { ChevronDown, ChevronUp, Map as MapIcon, Package, Plus, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { MapView } from "@/components/MapView"
import { ActiveOrdersList } from "@/components/ActiveOrdersList"
import { AddressFixAlertBanner } from "@/components/AddressFixAlertBanner"
import { CorrectOrderAddressDialog } from "@/components/CorrectOrderAddressDialog"
import {
  commercePanelClass,
  commercePanelHeaderClass,
  CommercePanelTitle,
} from "@/components/commerce/commerce-ui"
import type { ActiveOrder, ActiveOrderBusiness } from "@/lib/active-order"
import { sortActiveOrders } from "@/lib/active-order"
import { cn } from "@/lib/utils"
import {
  initialOperationsDashboardPlanningState,
  initialOperationsDashboardUiState,
  operationsDashboardPlanningReducer,
  operationsDashboardUiReducer,
} from "@/components/operations-dashboard-state"

type OperationsDashboardProps = {
  orders: ActiveOrder[]
  businesses: ActiveOrderBusiness[]
  selectedBusinessId: number
  hasMultipleBusinesses: boolean
  poolId: number | null
  apiBaseUrl: string
  geoapifyApiKey: string
  mapRefreshKey: number
  markingReadyOrderId?: number | null
  onMarkReady: (orderId: number) => void
  onCancelOrder: (order: ActiveOrder) => void
  onCreateOrder: () => void
  authApiFetch: (path: string, init?: RequestInit) => Promise<Response>
  onOrdersRefetch: () => Promise<void>
}

function MapPanel({
  apiBaseUrl,
  selectedBusinessId,
  poolId,
  mapRefreshKey,
  seedBusinesses,
  seedOrders,
  className,
  compact,
  fillHeight,
}: {
  apiBaseUrl: string
  selectedBusinessId: number
  poolId: number | null
  mapRefreshKey: number
  seedBusinesses: ActiveOrderBusiness[]
  seedOrders: ActiveOrder[]
  className?: string
  compact?: boolean
  fillHeight?: boolean
}) {
  return (
    <div
      className={cn(
        commercePanelClass,
        "relative isolate z-0 flex flex-col",
        fillHeight && "h-full min-h-0",
        className,
      )}
    >
      <div className={cn("shrink-0", commercePanelHeaderClass)}>
        <CommercePanelTitle
          icon={MapIcon}
          title="Mapa en vivo"
          subtitle={compact ? undefined : "Pedidos, comercio y repartidores"}
        />
      </div>
      <div
        className={cn(
          "p-4 sm:p-5",
          fillHeight && "flex min-h-0 flex-1 flex-col",
        )}
      >
        {selectedBusinessId > 0 ? (
          <div
            className={cn(
              "overflow-hidden rounded-xl border border-border/60",
              fillHeight && "flex min-h-0 flex-1 flex-col",
            )}
          >
            <MapView
              apiBaseUrl={apiBaseUrl}
              selectedBusinessId={selectedBusinessId}
              poolId={poolId}
              refreshKey={mapRefreshKey}
              fillContainer={fillHeight}
              seedBusinesses={seedBusinesses}
              seedOrders={seedOrders}
            />
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Elegí un comercio para ver el mapa.
          </p>
        )}
      </div>
    </div>
  )
}

export function OperationsDashboard({
  orders,
  businesses,
  selectedBusinessId,
  hasMultipleBusinesses,
  poolId,
  apiBaseUrl,
  geoapifyApiKey,
  mapRefreshKey,
  markingReadyOrderId = null,
  onMarkReady,
  onCancelOrder,
  onCreateOrder,
  authApiFetch,
  onOrdersRefetch,
}: OperationsDashboardProps) {
  const [ui, dispatchUi] = useReducer(operationsDashboardUiReducer, initialOperationsDashboardUiState)
  const [planning, dispatchPlanning] = useReducer(
    operationsDashboardPlanningReducer,
    initialOperationsDashboardPlanningState,
  )
  const sorted = sortActiveOrders(orders)
  const pendingCount = orders.filter((o) => o.status === "PENDING").length
  const readyCount = orders.filter((o) => o.status === "READY").length

  const loadPlanningDiagnostics = useCallback(async () => {
    if (poolId == null || readyCount === 0) {
      dispatchPlanning({ type: "reset" })
      return
    }
    dispatchPlanning({ type: "load_start" })
    try {
      const res = await authApiFetch(`/api/pools/${poolId}/planning/diagnostics`)
      if (!res.ok) {
        dispatchPlanning({ type: "load_success", diagnostics: null })
        return
      }
      dispatchPlanning({ type: "load_success", diagnostics: await res.json() })
    } catch {
      dispatchPlanning({ type: "load_success", diagnostics: null })
    } finally {
      dispatchPlanning({ type: "load_end" })
    }
  }, [authApiFetch, poolId, readyCount])

  useEffect(() => {
    void loadPlanningDiagnostics()
  }, [loadPlanningDiagnostics])

  const pollForOrderUpdates = useEffectEvent(() => {
    void onOrdersRefetch()
    if (readyCount > 0) {
      void loadPlanningDiagnostics()
    }
  })

  useEffect(() => {
    if (selectedBusinessId <= 0) return
    const timer = setInterval(() => {
      pollForOrderUpdates()
    }, 10_000)
    return () => clearInterval(timer)
  }, [selectedBusinessId])

  const handleRetryPlanning = async () => {
    if (poolId == null) return
    dispatchPlanning({ type: "set_retrying", retrying: true })
    try {
      await authApiFetch(`/api/pools/${poolId}/planning/run`, { method: "POST" })
      await onOrdersRefetch()
      await loadPlanningDiagnostics()
    } finally {
      dispatchPlanning({ type: "set_retrying", retrying: false })
    }
  }

  const ordersSubtitle =
    sorted.length === 0
      ? "Sin pedidos en curso"
      : `${sorted.length} pedido${sorted.length === 1 ? "" : "s"} en curso`

  return (
    <>
    <div className="grid grid-cols-1 gap-4 lg:h-full lg:grid-cols-2 lg:items-stretch lg:gap-6">
      <div className="flex flex-col lg:h-full lg:min-h-0">
        <div
          className={cn(
            commercePanelClass,
            "flex flex-col lg:h-full lg:min-h-0 lg:flex-1",
          )}
        >
          <div className={cn("shrink-0", commercePanelHeaderClass)}>
            <CommercePanelTitle icon={Package} title="Pedidos activos" subtitle={ordersSubtitle} />
          </div>

          <div className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
            {pendingCount > 0 ? (
              <div className="mx-5 mt-4 flex shrink-0 gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 sm:mx-6">
                <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-primary/15 text-xs font-bold tabular-nums text-primary">
                  {pendingCount}
                </span>
                <p className="text-sm leading-snug text-foreground">
                  {pendingCount === 1
                    ? "Hay un pedido en preparación. Marcá listo cuando esté para retiro."
                    : "Hay pedidos en preparación. Marcalos listos cuando estén para retiro."}
                </p>
              </div>
            ) : null}

            {readyCount > 0 && poolId == null ? (
              <div className="mx-5 mt-4 shrink-0 rounded-xl border border-amber-300/50 bg-amber-50/80 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-100 sm:mx-6">
                El comercio no pertenece a un pool. Unite a un pool para que el sistema pueda asignar
                repartidores.
              </div>
            ) : null}

            {readyCount > 0 && planning.diagnostics ? (
              <div className="mx-5 mt-4 flex shrink-0 flex-col gap-3 rounded-xl border border-amber-300/50 bg-amber-50/80 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-950/20 sm:mx-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                      {readyCount === 1
                        ? "1 pedido listo esperando repartidor"
                        : `${readyCount} pedidos listos esperando repartidor`}
                    </p>
                    <ul className="list-inside list-disc space-y-0.5 text-sm text-amber-900/90 dark:text-amber-100/90">
                      {planning.diagnostics.hints.map((hint) => (
                        <li key={hint}>{hint}</li>
                      ))}
                    </ul>
                    <p className="text-xs text-amber-800/80 dark:text-amber-200/70">
                      Repartidores en pool: {planning.diagnostics.riders_in_pool} · en turno:{" "}
                      {planning.diagnostics.riders_on_shift} · con GPS:{" "}
                      {planning.diagnostics.riders_plannable}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 border-amber-400/60 bg-background/80 text-sm font-semibold"
                    disabled={planning.retrying}
                    onClick={() => void handleRetryPlanning()}
                  >
                    <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", planning.retrying && "animate-spin")} />
                    {planning.retrying ? "Asignando…" : "Reintentar asignación"}
                  </Button>
                </div>
              </div>
            ) : null}

            {readyCount > 0 &&
            poolId != null &&
            planning.loaded &&
            !planning.diagnostics ? (
              <div className="mx-5 mt-4 flex shrink-0 flex-col gap-3 rounded-xl border border-amber-300/50 bg-amber-50/80 px-4 py-3 dark:border-amber-500/30 dark:bg-amber-950/20 sm:mx-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                      {readyCount === 1
                        ? "1 pedido listo sin repartidor asignado"
                        : `${readyCount} pedidos listos sin repartidor asignado`}
                    </p>
                    <p className="text-sm text-amber-900/90 dark:text-amber-100/90">
                      Todavía no hay motos disponibles o el sistema no pudo calcular la asignación.
                      Revisá que haya repartidores en turno con GPS activo.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 border-amber-400/60 bg-background/80 text-sm font-semibold"
                    disabled={planning.retrying}
                    onClick={() => void handleRetryPlanning()}
                  >
                    <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", planning.retrying && "animate-spin")} />
                    {planning.retrying ? "Asignando…" : "Reintentar asignación"}
                  </Button>
                </div>
              </div>
            ) : null}

            <AddressFixAlertBanner
              orders={sorted}
              onCorrect={(order) => dispatchUi({ type: "set_address_fix_order", order })}
            />

            <div className="px-5 py-4 sm:px-6 sm:py-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              {selectedBusinessId <= 0 ? (
                <div className="flex min-h-[12rem] items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/10 px-6 text-center text-sm text-muted-foreground lg:h-full">
                  {hasMultipleBusinesses
                    ? "Elegí un comercio en la barra superior."
                    : "No hay datos del comercio."}
                </div>
              ) : sorted.length === 0 ? (
                <div className="flex min-h-[12rem] flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/10 px-6 py-10 text-center lg:h-full">
                  <Package className="h-9 w-9 text-muted-foreground/50" />
                  <p className="mt-3 text-base font-bold text-foreground">Sin pedidos activos</p>
                  <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                    Cuando crees uno, va a aparecer acá con su estado y acciones.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="mt-5 gap-2 font-semibold shadow-md"
                    onClick={onCreateOrder}
                  >
                    <Plus className="h-4 w-4" />
                    Crear pedido
                  </Button>
                </div>
              ) : (
                <ActiveOrdersList
                  orders={sorted}
                  showBusiness={hasMultipleBusinesses}
                  markingReadyOrderId={markingReadyOrderId}
                  onMarkReady={onMarkReady}
                  onCancelOrder={onCancelOrder}
                  authFetch={authApiFetch}
                  onOrdersRefetch={onOrdersRefetch}
                  onOpenAddressFix={(order) => dispatchUi({ type: "set_address_fix_order", order })}
                />
              )}
            </div>
          </div>
        </div>

        <div className="mt-3 shrink-0 lg:hidden">
          <Collapsible open={ui.mapOpen} onOpenChange={(open) => dispatchUi({ type: "set_map_open", open })}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="w-full gap-2 font-semibold">
                {ui.mapOpen ? (
                  <>
                    <ChevronUp className="h-4 w-4" />
                    Ocultar mapa
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4" />
                    Ver mapa en vivo
                  </>
                )}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3">
              {ui.mapOpen ? (
                <MapPanel
                  apiBaseUrl={apiBaseUrl}
                  selectedBusinessId={selectedBusinessId}
                  poolId={poolId}
                  mapRefreshKey={mapRefreshKey}
                  seedBusinesses={businesses}
                  seedOrders={orders}
                  compact
                  fillHeight
                  className="h-[72vh] min-h-[26rem]"
                />
              ) : null}
            </CollapsibleContent>
          </Collapsible>
        </div>
      </div>

      <div className="hidden min-h-0 lg:flex lg:h-full lg:flex-col">
        <MapPanel
          apiBaseUrl={apiBaseUrl}
          selectedBusinessId={selectedBusinessId}
          poolId={poolId}
          mapRefreshKey={mapRefreshKey}
          seedBusinesses={businesses}
          seedOrders={orders}
          fillHeight
          className="h-full"
        />
      </div>
    </div>

    {ui.addressFixOrder ? (
      <CorrectOrderAddressDialog
        order={ui.addressFixOrder}
        open
        onOpenChange={(open) => {
          if (!open) dispatchUi({ type: "set_address_fix_order", order: null })
        }}
        authFetch={authApiFetch}
        onUpdated={onOrdersRefetch}
        geoapifyApiKey={geoapifyApiKey}
        apiBaseUrl={apiBaseUrl}
      />
    ) : null}
    </>
  )
}
