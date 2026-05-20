"use client"

import { useState } from "react"
import { ChevronDown, ChevronUp, Map as MapIcon, Package, Plus } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { MapView } from "@/components/MapView"
import { ActiveOrdersList } from "@/components/ActiveOrdersList"
import type { ActiveOrder } from "@/lib/active-order"
import { sortActiveOrders } from "@/lib/active-order"
import { cn } from "@/lib/utils"

type OperationsDashboardProps = {
  orders: ActiveOrder[]
  selectedBusinessId: number
  hasMultipleBusinesses: boolean
  poolId: number | null
  apiBaseUrl: string
  mapRefreshKey: number
  onMarkReady: (orderId: number) => void
  onCancelOrder: (order: ActiveOrder) => void
  onCreateOrder: () => void
}

function MapPanel({
  apiBaseUrl,
  selectedBusinessId,
  poolId,
  mapRefreshKey,
  className,
  compact,
  fillHeight,
}: {
  apiBaseUrl: string
  selectedBusinessId: number
  poolId: number | null
  mapRefreshKey: number
  className?: string
  compact?: boolean
  fillHeight?: boolean
}) {
  return (
    <Card
      className={cn(
        "flex flex-col overflow-hidden border border-border/70 shadow-xl",
        fillHeight && "h-full min-h-0",
        className,
      )}
    >
      <div className="shrink-0 border-b border-border/60 px-5 py-4">
        <div className="flex items-center gap-2">
          <MapIcon className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">Mapa en vivo</h2>
        </div>
        {!compact ? (
          <p className="mt-0.5 text-xs text-muted-foreground">Pedidos, comercio y repartidores</p>
        ) : null}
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
              "overflow-hidden rounded-lg border border-border/60",
              fillHeight && "flex min-h-0 flex-1 flex-col",
            )}
          >
            <MapView
              apiBaseUrl={apiBaseUrl}
              selectedBusinessId={selectedBusinessId}
              poolId={poolId}
              refreshKey={mapRefreshKey}
              fillContainer={fillHeight}
            />
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Elegí un comercio para ver el mapa.
          </p>
        )}
      </div>
    </Card>
  )
}

export function OperationsDashboard({
  orders,
  selectedBusinessId,
  hasMultipleBusinesses,
  poolId,
  apiBaseUrl,
  mapRefreshKey,
  onMarkReady,
  onCancelOrder,
  onCreateOrder,
}: OperationsDashboardProps) {
  const [mapOpen, setMapOpen] = useState(false)
  const sorted = sortActiveOrders(orders)
  const pendingCount = orders.filter((o) => o.status === "PENDING").length

  return (
    <div className="grid grid-cols-1 gap-4 lg:h-full lg:grid-cols-5 lg:items-stretch lg:gap-6">
      <div className="flex flex-col lg:col-span-3 lg:h-full lg:min-h-0">
        <Card className="flex flex-col overflow-hidden border border-border/70 bg-card shadow-xl lg:h-full lg:min-h-0 lg:flex-1">
          <div className="shrink-0 border-b border-border/60 px-5 py-4 sm:px-6">
            <h2 className="text-lg font-bold text-foreground">Pedidos activos</h2>
            <div className="mt-1.5 h-0.5 w-12 rounded-full bg-gradient-to-r from-secondary to-primary" />
            <p className="mt-2 text-xs text-muted-foreground">
              {sorted.length === 0
                ? "Sin pedidos en curso"
                : `${sorted.length} pedido${sorted.length === 1 ? "" : "s"} en curso`}
            </p>
          </div>

          <div className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
            {pendingCount > 0 ? (
              <div className="mx-5 mt-4 flex shrink-0 gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 sm:mx-6">
                <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-primary/15 text-xs font-semibold tabular-nums text-primary">
                  {pendingCount}
                </span>
                <p className="text-sm leading-snug text-foreground/90">
                  {pendingCount === 1
                    ? "Hay un pedido en preparación. Marcá listo cuando esté para retiro."
                    : "Hay pedidos en preparación. Marcalos listos cuando estén para retiro."}
                </p>
              </div>
            ) : null}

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
                  <p className="mt-3 font-semibold text-foreground">Sin pedidos activos</p>
                  <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                    Cuando crees uno, va a aparecer acá con su estado y acciones.
                  </p>
                  <Button
                    type="button"
                    className="mt-5 gap-2 font-bold shadow-lg hover:shadow-xl"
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
                  onMarkReady={onMarkReady}
                  onCancelOrder={onCancelOrder}
                />
              )}
            </div>
          </div>
        </Card>

        <div className="mt-3 shrink-0 lg:hidden">
          <Collapsible open={mapOpen} onOpenChange={setMapOpen}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="outline" className="w-full gap-2 font-semibold">
                {mapOpen ? (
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
              {mapOpen ? (
                <MapPanel
                  apiBaseUrl={apiBaseUrl}
                  selectedBusinessId={selectedBusinessId}
                  poolId={poolId}
                  mapRefreshKey={mapRefreshKey}
                  compact
                  fillHeight
                  className="h-[72vh] min-h-[26rem]"
                />
              ) : null}
            </CollapsibleContent>
          </Collapsible>
        </div>
      </div>

      <div className="hidden min-h-0 lg:col-span-2 lg:flex lg:h-full lg:flex-col">
        <MapPanel
          apiBaseUrl={apiBaseUrl}
          selectedBusinessId={selectedBusinessId}
          poolId={poolId}
          mapRefreshKey={mapRefreshKey}
          fillHeight
          className="h-full"
        />
      </div>
    </div>
  )
}
