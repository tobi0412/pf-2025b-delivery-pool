"use client"

import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent } from "@/components/ui/tabs"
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
import {
  poolFlatFormStackClass,
  poolHeaderClass,
  PoolRoleBadge,
  PoolSectionTitle,
  poolShellClass,
  poolSectionClass,
  PoolTabsList,
  PoolTabsTrigger,
} from "@/components/pool/pool-ui"
import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"
import { Settings2, Wallet } from "lucide-react"

const FLAT_EMBEDDED =
  `${poolFlatFormStackClass} [&_[data-slot=card]]:pb-6`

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
    <Card className={poolShellClass}>
      <div className={poolHeaderClass}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
            <Settings2 className="h-4 w-4 text-primary" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold tracking-tight text-foreground">
                {poolName || `Pool #${poolId}`}
              </h2>
              <PoolRoleBadge variant="admin">Administrador del pool</PoolRoleBadge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Configuración operativa del pool cooperativo
            </p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="operacion" className="gap-0">
        <div className="px-3 pt-4 sm:px-5">
          <PoolTabsList>
            <PoolTabsTrigger value="operacion">Operación</PoolTabsTrigger>
            <PoolTabsTrigger value="honorarios">Honorarios</PoolTabsTrigger>
            <PoolTabsTrigger value="cobros">Cobros</PoolTabsTrigger>
            <PoolTabsTrigger value="turnos">Turnos</PoolTabsTrigger>
            <PoolTabsTrigger value="liquidaciones">Liquidaciones</PoolTabsTrigger>
            <PoolTabsTrigger value="registro">Registro</PoolTabsTrigger>
          </PoolTabsList>
        </div>

        <TabsContent value="operacion" className={`px-3 pb-5 pt-4 sm:px-5 ${FLAT_EMBEDDED}`}>
          <PoolRadiusConfigSection poolId={poolId} authFetch={authFetch} />
          <PoolDiscoveryConfigSection poolId={poolId} authFetch={authFetch} />
          <PoolCashLimitConfigSection poolId={poolId} authFetch={authFetch} />
        </TabsContent>

        <TabsContent value="honorarios" className={`px-3 pb-5 pt-4 sm:px-5 ${FLAT_EMBEDDED}`}>
          <PoolHonorarioConfigSection poolId={poolId} isAdmin authFetch={authFetch} />
          <PoolCashCompensationConfigSection poolId={poolId} authFetch={authFetch} />
        </TabsContent>

        <TabsContent value="cobros" className={`px-3 pb-5 pt-4 sm:px-5 ${FLAT_EMBEDDED}`}>
          <PoolPayoutSection
            poolId={poolId}
            isAdmin
            isBusinessMember={myBusinessIds.length > 0}
            authFetch={authFetch}
            mode="admin-config"
          />
        </TabsContent>

        <TabsContent value="turnos" className={`px-3 pb-5 pt-4 sm:px-5 ${FLAT_EMBEDDED}`}>
          <PoolShiftSlotsAdminSection
            poolId={poolId}
            slots={shiftSlots}
            onSlotsChange={onSlotsChange}
            authFetch={authFetch}
            onError={onError}
          />
        </TabsContent>

        <TabsContent value="liquidaciones" className="space-y-6 px-3 pb-5 pt-4 sm:px-5">
          <div className={poolSectionClass}>
            <PoolSectionTitle icon={Wallet}>Liquidaciones y ajustes</PoolSectionTitle>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Cada lunes se abre la liquidación de la semana en curso (preview en vivo). Los ajustes
              manuales impactan el neto mientras esté en curso; al cerrar queda congelada.
            </p>
            <Separator />
            <PoolLiquidationsSection
              poolId={poolId}
              isAdmin
              myBusinessIds={myBusinessIds}
              authFetch={authFetch}
              allowManualAdjustments
            />
          </div>
          <div className={FLAT_EMBEDDED}>
            <PoolDailyCashCompensationSection
              poolId={poolId}
              authFetch={authFetch}
              onMessage={onError}
            />
          </div>
        </TabsContent>

        <TabsContent value="registro" className={`space-y-8 px-3 pb-5 pt-4 sm:px-5 ${FLAT_EMBEDDED}`}>
          <CashSettlementsPendingSection poolId={poolId} authFetch={authFetch} readOnly />
          <PoolIncidentsSection poolId={poolId} authFetch={authFetch} />
          <PoolComplianceSection poolId={poolId} authFetch={authFetch} />
        </TabsContent>
      </Tabs>
    </Card>
  )
}
