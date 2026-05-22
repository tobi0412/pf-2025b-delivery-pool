"use client"

import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import PoolComplianceSection from "@/components/PoolComplianceSection"
import PoolHonorarioConfigSection from "@/components/PoolHonorarioConfigSection"
import PoolIncidentsSection from "@/components/PoolIncidentsSection"
import CashSettlementsPendingSection from "@/components/CashSettlementsPendingSection"
import PoolLiquidationsSection from "@/components/PoolLiquidationsSection"
import PoolPayoutSection from "@/components/PoolPayoutSection"
import PoolRadiusConfigSection from "@/components/PoolRadiusConfigSection"
import PoolCashLimitConfigSection from "@/components/PoolCashLimitConfigSection"
import PoolDiscoveryConfigSection from "@/components/PoolDiscoveryConfigSection"
import PoolCashCompensationConfigSection from "@/components/PoolCashCompensationConfigSection"
import PoolDailyCashCompensationSection from "@/components/PoolDailyCashCompensationSection"
import PoolShiftSlotsAdminSection from "@/components/PoolShiftSlotsAdminSection"
import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"

const EMBEDDED_SECTIONS =
  "[&_[data-slot=card]]:rounded-lg [&_[data-slot=card]]:border-2 [&_[data-slot=card]]:border-muted/60 [&_[data-slot=card]]:bg-card [&_[data-slot=card]]:p-4 [&_[data-slot=card]]:shadow-md [&_[data-slot=card]]:gap-3"

type PoolAdminWorkspaceProps = {
  poolId: number
  poolName: string
  myBusinessIds: number[]
  shiftSlots: ShiftSlotRow[]
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  onSlotsChange: (slots: ShiftSlotRow[]) => void
  onError: (message: string) => void
}

export default function PoolAdminWorkspace({
  poolId,
  poolName,
  myBusinessIds,
  shiftSlots,
  authFetch,
  onSlotsChange,
  onError,
}: PoolAdminWorkspaceProps) {
  return (
    <Card className="gap-0 overflow-hidden border-2 border-secondary/20 p-0 shadow-xl">
      <div className="border-b-2 border-muted/40 px-6 py-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-xl font-bold text-foreground">
              {poolName || `Pool #${poolId}`}
            </h2>
            <span className="inline-block rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground shadow-md">
              Administrador del pool
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Radio operativo, honorarios, turnos, cobros y liquidaciones
          </p>
        </div>
      </div>

      <Tabs defaultValue="general" className="gap-0">
        <div className="px-2 pt-3 sm:px-4">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="turnos">Turnos</TabsTrigger>
            <TabsTrigger value="liquidaciones">Liquidaciones</TabsTrigger>
            <TabsTrigger value="registro">Registro</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="general" className={`space-y-4 px-2 pb-4 pt-3 sm:px-4 ${EMBEDDED_SECTIONS}`}>
          <PoolRadiusConfigSection poolId={poolId} authFetch={authFetch} />
          <PoolDiscoveryConfigSection poolId={poolId} authFetch={authFetch} />
          <PoolCashLimitConfigSection poolId={poolId} authFetch={authFetch} />
          <PoolHonorarioConfigSection poolId={poolId} isAdmin authFetch={authFetch} />
          <PoolCashCompensationConfigSection poolId={poolId} authFetch={authFetch} />
          <PoolPayoutSection
            poolId={poolId}
            isAdmin
            isBusinessMember={myBusinessIds.length > 0}
            authFetch={authFetch}
            mode="admin-config"
          />
        </TabsContent>

        <TabsContent value="turnos" className={`space-y-4 px-2 pb-4 pt-3 sm:px-4 ${EMBEDDED_SECTIONS}`}>
          <PoolShiftSlotsAdminSection
            poolId={poolId}
            slots={shiftSlots}
            onSlotsChange={onSlotsChange}
            authFetch={authFetch}
            onError={onError}
          />
        </TabsContent>

        <TabsContent value="liquidaciones" className="space-y-4 px-2 pb-4 pt-3 sm:px-4">
          <div className="rounded-lg border-2 border-muted/60 bg-card p-4 shadow-md">
            <div>
              <p className="text-sm font-bold text-foreground">Liquidaciones y ajustes</p>
              <div className="mt-2 h-0.5 w-10 rounded-full bg-gradient-to-r from-primary to-accent" />
              <p className="mt-2 text-xs text-muted-foreground">
                Cada lunes se abre la liquidación de la semana en curso (preview en vivo). Los ajustes manuales
                impactan el neto mientras esté EN CURSO; al cerrar queda congelada.
              </p>
            </div>
            <Separator className="my-3" />
            <div className="**:data-[testid=liquidation-section]:border-0 **:data-[testid=liquidation-section]:p-0">
              <PoolLiquidationsSection
                poolId={poolId}
                isAdmin
                myBusinessIds={myBusinessIds}
                authFetch={authFetch}
                allowManualAdjustments
              />
            </div>
          </div>
          <PoolDailyCashCompensationSection
            poolId={poolId}
            authFetch={authFetch}
            onMessage={onError}
          />
        </TabsContent>

        <TabsContent value="registro" className={`space-y-4 px-2 pb-4 pt-3 sm:px-4 ${EMBEDDED_SECTIONS}`}>
          <CashSettlementsPendingSection poolId={poolId} authFetch={authFetch} readOnly />
          <PoolIncidentsSection poolId={poolId} authFetch={authFetch} />
          <PoolComplianceSection poolId={poolId} authFetch={authFetch} />
        </TabsContent>
      </Tabs>
    </Card>
  )
}
