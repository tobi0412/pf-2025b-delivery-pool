"use client"

import type { ActiveOrder, ActiveOrderBusiness } from "@/lib/active-order"
import type { PoolGeoCircle } from "@/lib/public-pool-geo"
import { AlertCircle } from "lucide-react"
import { GeoapifyContext } from "@geoapify/react-geocoder-autocomplete"
import "@geoapify/geocoder-autocomplete/styles/minimal.css"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { CommerceAppHeader } from "@/components/CommerceAppHeader"
import { CommerceContextBar } from "@/components/CommerceContextBar"
import { CreateBusinessForm, type BusinessFormFields } from "@/components/CreateBusinessForm"
import { CreateOrderSheet } from "@/components/CreateOrderSheet"
import { OperationsDashboard } from "@/components/OperationsDashboard"
import { PendingCashSettlementsBanner } from "@/components/PendingCashSettlementsBanner"
import { PendingDailyCashCompensationBanner } from "@/components/PendingDailyCashCompensationBanner"

type AuthApiFetch = (path: string, init?: RequestInit) => Promise<Response>

type DeliveryPoolPanelViewProps = {
  apiBaseUrl: string
  geoapifyApiKey: string
  defaultPoolId: number
  userEmail: string
  businesses: ActiveOrderBusiness[]
  selectedBusinessId: number
  selectedPoolId: number | null
  activeOrdersFiltered: ActiveOrder[]
  activeOrders: ActiveOrder[]
  loading: boolean
  error: string | null
  mapRefreshKey: number
  createOrderOpen: boolean
  orderToCancel: ActiveOrder | null
  cancellingOrder: boolean
  settlementNotice: string | null
  settlementsRefreshKey: number
  markingReadyOrderId: number | null
  onboardingBusinessInitial: Partial<BusinessFormFields> | undefined
  poolOnboardingFilterCircle: PoolGeoCircle | null
  authApiFetch: AuthApiFetch
  onBusinessChange: (id: number) => void
  onSignOut: () => void | Promise<void>
  onSetError: (message: string | null) => void
  onOnboardingSuccess: () => void | Promise<void>
  onCreateOrderOpenChange: (open: boolean) => void
  onSettlementAction: (message: string) => void
  onMarkReady: (id: number) => void
  onCancelOrder: (order: ActiveOrder) => void
  onOrdersRefetch: () => Promise<void>
  onCancelDialogOpenChange: (open: boolean) => void
  onConfirmCancelOrder: () => void | Promise<void>
}

export function DeliveryPoolPanelView({
  apiBaseUrl,
  geoapifyApiKey,
  defaultPoolId,
  userEmail,
  businesses,
  selectedBusinessId,
  selectedPoolId,
  activeOrdersFiltered,
  activeOrders,
  loading,
  error,
  mapRefreshKey,
  createOrderOpen,
  orderToCancel,
  cancellingOrder,
  settlementNotice,
  settlementsRefreshKey,
  markingReadyOrderId,
  onboardingBusinessInitial,
  poolOnboardingFilterCircle,
  authApiFetch,
  onBusinessChange,
  onSignOut,
  onSetError,
  onOnboardingSuccess,
  onCreateOrderOpenChange,
  onSettlementAction,
  onMarkReady,
  onCancelOrder,
  onOrdersRefetch,
  onCancelDialogOpenChange,
  onConfirmCancelOrder,
}: DeliveryPoolPanelViewProps) {
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
          <p className="text-muted-foreground">Cargando...</p>
        </div>
      </div>
    )
  }

  if (businesses.length === 0) {
    return (
      <GeoapifyContext apiKey={geoapifyApiKey}>
        <div className="min-h-screen bg-gradient-to-br from-background via-muted to-background">
          <CommerceAppHeader email={userEmail} businesses={[]} onSignOut={onSignOut} />
          <main className="p-4 pb-10 md:p-8">
            <div className="mx-auto max-w-xl space-y-6">
              <p className="text-sm text-muted-foreground">
                Completá el alta de tu comercio para ver pedidos y el mapa.
              </p>
              {error ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                  {error}
                </div>
              ) : null}
              <CreateBusinessForm
                initialValues={onboardingBusinessInitial}
                onError={onSetError}
                apiBaseUrl={apiBaseUrl}
                geoapifyApiKey={geoapifyApiKey}
                defaultPoolId={defaultPoolId}
                poolAddressFilterCircle={poolOnboardingFilterCircle}
                onSuccess={onOnboardingSuccess}
              />
            </div>
          </main>
        </div>
      </GeoapifyContext>
    )
  }

  return (
    <GeoapifyContext apiKey={geoapifyApiKey}>
      <div className="min-h-screen bg-gradient-to-br from-background via-muted/30 to-background lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden">
        <CommerceAppHeader
          email={userEmail}
          businesses={businesses}
          selectedBusinessId={selectedBusinessId}
          onBusinessChange={onBusinessChange}
          onSignOut={onSignOut}
        />

        <CommerceContextBar
          businesses={businesses}
          selectedBusinessId={selectedBusinessId}
          onBusinessChange={onBusinessChange}
          onCreateOrder={() => onCreateOrderOpenChange(true)}
        />

        <main className="mx-auto w-full max-w-7xl px-4 py-4 pb-10 md:px-8 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden lg:pb-4">
          {error ? (
            <div className="mb-3 flex shrink-0 items-start gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-4 text-destructive backdrop-blur-sm">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Error</p>
                <p className="text-sm">{error}</p>
              </div>
            </div>
          ) : null}

          {settlementNotice ? (
            <div className="mb-3 shrink-0 rounded-lg border border-emerald-300/40 bg-emerald-50/80 px-4 py-2 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/20 dark:text-emerald-100">
              {settlementNotice}
            </div>
          ) : null}

          {selectedBusinessId > 0 && selectedPoolId != null ? (
            <PendingDailyCashCompensationBanner
              authFetch={authApiFetch}
              poolId={selectedPoolId}
              selectedBusinessId={selectedBusinessId}
              refreshKey={settlementsRefreshKey}
              onAction={onSettlementAction}
            />
          ) : null}

          {selectedBusinessId > 0 ? (
            <PendingCashSettlementsBanner
              authFetch={authApiFetch}
              selectedBusinessId={selectedBusinessId}
              refreshKey={settlementsRefreshKey}
              onAction={onSettlementAction}
            />
          ) : null}

          <div className="lg:min-h-0 lg:flex-1">
            <OperationsDashboard
              orders={activeOrdersFiltered}
              mapOrders={activeOrders}
              businesses={businesses}
              selectedBusinessId={selectedBusinessId}
              hasMultipleBusinesses={businesses.length > 1}
              poolId={selectedPoolId}
              apiBaseUrl={apiBaseUrl}
              geoapifyApiKey={geoapifyApiKey}
              mapRefreshKey={mapRefreshKey}
              markingReadyOrderId={markingReadyOrderId}
              onMarkReady={onMarkReady}
              onCancelOrder={onCancelOrder}
              onCreateOrder={() => onCreateOrderOpenChange(true)}
              authApiFetch={authApiFetch}
              onOrdersRefetch={onOrdersRefetch}
            />
          </div>
        </main>

        <CreateOrderSheet
          open={createOrderOpen}
          onOpenChange={onCreateOrderOpenChange}
          selectedBusinessId={selectedBusinessId}
          apiBaseUrl={apiBaseUrl}
          geoapifyApiKey={geoapifyApiKey}
          onError={onSetError}
          onSuccess={onOrdersRefetch}
        />

        <AlertDialog open={orderToCancel != null} onOpenChange={onCancelDialogOpenChange}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Cancelar este pedido?</AlertDialogTitle>
              <AlertDialogDescription>
                {orderToCancel ? (
                  <>
                    Se cancelará <span className="font-medium text-foreground">{orderToCancel.description}</span> hacia{" "}
                    {orderToCancel.destination_address}. Esta acción no se puede deshacer.
                    {orderToCancel.status === "ASSIGNED" ? (
                      <span className="mt-2 block">El repartidor asignado dejará de tener este pedido en su ruta.</span>
                    ) : null}
                  </>
                ) : null}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={cancellingOrder}>Volver</AlertDialogCancel>
              <AlertDialogAction
                disabled={cancellingOrder}
                className="bg-destructive text-white hover:bg-destructive/90"
                onClick={(event) => {
                  event.preventDefault()
                  void onConfirmCancelOrder()
                }}
              >
                {cancellingOrder ? "Cancelando..." : "Cancelar pedido"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </GeoapifyContext>
  )
}
