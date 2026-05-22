"use client"

import type { ComponentType, ReactNode } from "react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import PoolConfigSummarySection from "@/components/PoolConfigSummarySection"
import PoolJoinRequestsSection from "@/components/PoolJoinRequestsSection"
import PoolLiquidationsSection from "@/components/PoolLiquidationsSection"
import PoolPayoutSection from "@/components/PoolPayoutSection"
import CashSettlementsPendingSection from "@/components/CashSettlementsPendingSection"
import PoolShiftSlotsList from "@/components/PoolShiftSlotsList"
import { formatTime } from "@/lib/pool-shift-slot-utils"
import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"
import {
  Clock,
  Copy,
  Link2,
  LogOut,
  Settings2,
  Store,
  UserCircle2,
} from "lucide-react"

export type PoolRosterApi = {
  pool: {
    id: number
    name: string
    admin_business_id: number | null
    operation_radius_meters: number | null
    cash_limit_default: number | null
    active: boolean | null
  }
  businesses: { id: number; name: string; is_admin: boolean }[]
  riders: {
    id: number
    name: string
    current_cash_amount?: number | null
    cash_limit?: number | null
    cash_settlement_blocked?: boolean | null
    settlement_required?: boolean | null
    settlement_due_business_name?: string | null
    settlement_due_deadline_at?: string | null
  }[]
}

export type ShiftReservationRow = {
  id: number
  rider_id: number
  rider_name: string
  pool_id: number
  slot_id: number
  service_date: string
  start_time: string
  end_time: string
  slot_label: string | null
  checked_in: boolean
  checked_in_at?: string | null
  checked_out_at?: string | null
}

function formatGraceDeadline(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(d)
}

/** @deprecated use ShiftReservationRow */
export type ShiftBookingRow = ShiftReservationRow

export type ShiftHistoryRow = {
  id: number
  reservation_id: number | null
  rider_id: number
  rider_name: string
  pool_id: number
  slot_id: number
  service_date: string
  start_time: string
  end_time: string
  slot_label: string | null
  event_type: string
  occurred_at: string
  metadata_json?: string | null
}

type BusinessInPool = {
  id: number
  name: string
}

type InviteInfo = {
  token: string
  expires_at: string
  invitee_type: string
}

type RiderInviteInfo = {
  token: string
  expires_at: string
}

type PoolWorkspaceProps = {
  poolId: number
  roster: PoolRosterApi | undefined
  mine: BusinessInPool[]
  shiftSlots: ShiftSlotRow[]
  shiftBookings: ShiftReservationRow[]
  shiftHistory?: ShiftHistoryRow[]
  invite: InviteInfo | null | undefined
  riderInvite: RiderInviteInfo | null | undefined
  leaveBizChoice: number | "" | undefined
  busy: boolean
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
  formatKm: (meters: number | null | undefined) => string
  onLeaveBizChoiceChange: (businessId: number | "") => void
  onGenerateInvite: () => void
  onGenerateRiderInvite: () => void
  onRemoveFromPool: (kind: "rider" | "business", memberId: number) => void
  onLeavePool: () => void
  onCopyInviteLink: (token: string) => void
  onCopyRiderInviteLink: (token: string) => void
  onRosterRefresh?: () => void
  initialTab?: string
}

const POOL_TABS = ["resumen", "turnos", "rendiciones", "liquidaciones", "solicitudes", "invitaciones"] as const

const LIST_ITEM_CLASS =
  "flex items-center justify-between gap-2 rounded-lg border-2 border-muted/60 p-3 text-sm shadow-md transition-all hover:border-primary/50 hover:bg-muted/30 hover:shadow-lg"

const SUB_PANEL_CLASS = "rounded-lg border-2 border-muted/60 bg-card p-4 shadow-md"

function SectionTitle({ icon: Icon, children }: { icon: ComponentType<{ className?: string }>; children: ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-sm font-bold text-foreground">
        <Icon className="h-4 w-4 text-primary" />
        {children}
      </div>
      <div className="mt-2 h-0.5 w-10 rounded-full bg-gradient-to-r from-primary to-accent" />
    </div>
  )
}

function formatCash(actual: number | null | undefined, limit: number | null | undefined): string {
  const a = actual ?? 0
  const l = limit ?? 0
  return `$${a.toLocaleString("es-AR")} / $${l.toLocaleString("es-AR")}`
}

export default function PoolWorkspace({
  poolId,
  roster,
  mine,
  shiftSlots,
  shiftBookings,
  shiftHistory = [],
  invite,
  riderInvite,
  leaveBizChoice,
  busy,
  authFetch,
  formatKm,
  onLeaveBizChoiceChange,
  onGenerateInvite,
  onGenerateRiderInvite,
  onRemoveFromPool,
  onLeavePool,
  onCopyInviteLink,
  onCopyRiderInviteLink,
  onRosterRefresh,
  initialTab,
}: PoolWorkspaceProps) {
  const [activeTab, setActiveTab] = useState(() =>
    initialTab && (POOL_TABS as readonly string[]).includes(initialTab) ? initialTab : "resumen",
  )

  useEffect(() => {
    if (initialTab && (POOL_TABS as readonly string[]).includes(initialTab)) {
      setActiveTab(initialTab)
    }
  }, [initialTab])

  const myIds = mine.map((b) => b.id)
  const isAdminHere =
    roster?.pool.admin_business_id != null &&
    mine.some((b) => b.id === roster.pool.admin_business_id)

  const bizCount = roster?.businesses.length ?? 0
  const riderCount = roster?.riders.length ?? 0

  const leaveNeedsPick = myIds.length > 1
  const leavePick = leaveBizChoice

  const effectiveLeaveBizId: number | null =
    mine.length === 1
      ? mine[0].id
      : typeof leavePick === "number" && myIds.includes(leavePick)
        ? leavePick
        : null

  const adminBizId = roster?.pool.admin_business_id
  const soloParaAdminSalir =
    adminBizId != null &&
    bizCount === 1 &&
    riderCount === 0 &&
    myIds.includes(adminBizId)

  const puedeSalir =
    roster &&
    mine.some((b) => {
      if (b.id === roster.pool.admin_business_id) {
        return soloParaAdminSalir
      }
      return true
    })

  const leaveIsClosingPool =
    roster &&
    effectiveLeaveBizId != null &&
    roster.pool.admin_business_id === effectiveLeaveBizId &&
    bizCount === 1 &&
    riderCount === 0

  return (
    <Card className="gap-0 overflow-hidden border-2 border-secondary/20 p-0 shadow-xl">
      <div className="border-b-2 border-muted/40 px-6 py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold text-foreground">
                {roster?.pool.name ?? `Pool #${poolId}`}
              </h2>
              {roster?.pool.active === false && (
                <Badge variant="secondary" className="font-normal shadow-sm">
                  Inactivo
                </Badge>
              )}
              {isAdminHere ? (
                <span className="inline-block rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground shadow-md">
                  Administrás este pool
                </span>
              ) : mine.length > 0 ? (
                <span className="inline-block rounded-full border-2 border-muted/60 px-3 py-1 text-xs font-bold text-foreground shadow-sm">
                  Mi comercio en el pool
                </span>
              ) : null}
            </div>
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span>Radio: {formatKm(roster?.pool.operation_radius_meters)}</span>
              <span>
                Comercios: {bizCount} · Repartidores: {riderCount}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {isAdminHere && (
              <Button
                size="sm"
                className="gap-2 font-bold shadow-lg hover:shadow-xl"
                asChild
              >
                <Link href={`/pools/${poolId}/admin`}>
                  <Settings2 className="h-4 w-4" />
                  Editar configuración
                </Link>
              </Button>
            )}
            {puedeSalir && (
              <>
                {leaveNeedsPick && (
                  <select
                    className="h-9 max-w-[180px] rounded-lg border-2 border-primary/30 bg-background px-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
                    value={leavePick === undefined || leavePick === "" ? "" : String(leavePick)}
                    onChange={(e) =>
                      onLeaveBizChoiceChange(e.target.value ? Number(e.target.value) : "")
                    }
                  >
                    <option value="">Comercio a sacar…</option>
                    {mine.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-2 font-semibold shadow-md"
                  disabled={busy || (leaveNeedsPick && (leavePick === "" || leavePick === undefined))}
                  onClick={onLeavePool}
                >
                  <LogOut className="h-4 w-4" />
                  {leaveIsClosingPool ? "Cerrar pool y salir" : "Salir del pool"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-0">
        <div className="px-2 pt-3 sm:px-4">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="resumen">Resumen</TabsTrigger>
            <TabsTrigger value="turnos">Turnos</TabsTrigger>
            <TabsTrigger value="rendiciones">Rendiciones</TabsTrigger>
            <TabsTrigger value="liquidaciones">Liquidaciones</TabsTrigger>
            {isAdminHere && <TabsTrigger value="solicitudes">Solicitudes</TabsTrigger>}
            <TabsTrigger value="invitaciones">Invitaciones</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="resumen" className="space-y-4 px-2 pb-4 pt-3 sm:px-4">
            <PoolConfigSummarySection poolId={poolId} authFetch={authFetch} />

            <div className="grid gap-4 md:grid-cols-2">
              <div className={SUB_PANEL_CLASS}>
                <SectionTitle icon={Store}>Comercios en el pool</SectionTitle>
                <Separator className="my-3" />
                {!roster || roster.businesses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nadie cargado todavía.</p>
                ) : (
                  <ul className="space-y-2">
                    {roster.businesses.map((mb) => (
                      <li key={mb.id} className={LIST_ITEM_CLASS}>
                        <span className="truncate font-bold">{mb.name || `Comercio #${mb.id}`}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          {mb.is_admin && (
                            <span className="rounded-full bg-secondary/20 px-2 py-0.5 text-[10px] font-bold text-foreground">
                              Admin
                            </span>
                          )}
                          {myIds.includes(mb.id) && (
                            <span className="rounded-full border border-muted/60 px-2 py-0.5 text-[10px] font-bold">
                              Vos
                            </span>
                          )}
                          {isAdminHere && !mb.is_admin && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                              disabled={busy}
                              onClick={() => onRemoveFromPool("business", mb.id)}
                            >
                              Quitar
                            </Button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className={SUB_PANEL_CLASS}>
                <SectionTitle icon={UserCircle2}>Repartidores en el pool</SectionTitle>
                <Separator className="my-3" />
                {!roster || roster.riders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin repartidores.</p>
                ) : (
                  <ul className="space-y-2">
                    {roster.riders.map((r) => (
                      <li key={r.id} className={`${LIST_ITEM_CLASS} flex-wrap`}>
                        <div className="min-w-0 flex-1 space-y-1">
                          <span className="truncate font-bold">{r.name}</span>
                          {isAdminHere && (
                            <p className="text-xs text-muted-foreground">
                              Efectivo: {formatCash(r.current_cash_amount, r.cash_limit)}
                              {r.settlement_required ? " · tope alcanzado" : ""}
                              {r.settlement_due_deadline_at
                                ? ` · rendir antes de ${formatGraceDeadline(r.settlement_due_deadline_at) ?? r.settlement_due_deadline_at}${
                                    r.settlement_due_business_name
                                      ? ` en ${r.settlement_due_business_name}`
                                      : ""
                                  }`
                                : ""}
                            </p>
                          )}
                          {isAdminHere && r.cash_settlement_blocked ? (
                            <Badge variant="destructive" className="text-xs">
                              Rendición bloqueada
                            </Badge>
                          ) : null}
                        </div>
                        {isAdminHere && (
                          <div className="flex shrink-0 flex-wrap gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7"
                              disabled={busy}
                              onClick={() =>
                                void (async () => {
                                  const blocked = !r.cash_settlement_blocked
                                  const res = await authFetch(
                                    `/api/pools/${poolId}/riders/${r.id}/cash-settlement-blocked`,
                                    {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ blocked }),
                                    }
                                  )
                                  if (res.ok) onRosterRefresh?.()
                                })()
                              }
                            >
                              {r.cash_settlement_blocked ? "Desbloquear" : "Bloquear"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                              disabled={busy}
                              onClick={() => onRemoveFromPool("rider", r.id)}
                            >
                              Quitar
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {mine.length > 0 && !isAdminHere && (
              <PoolPayoutSection
                poolId={poolId}
                isAdmin={false}
                isBusinessMember
                authFetch={authFetch}
              />
            )}
        </TabsContent>

        <TabsContent value="turnos" className="space-y-4 px-2 pb-4 pt-3 sm:px-4">
            <PoolShiftSlotsList slots={shiftSlots} />

            <div className={SUB_PANEL_CLASS}>
              <SectionTitle icon={Clock}>Reservas activas</SectionTitle>
              <Separator className="my-3" />
              {shiftBookings.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin reservas activas.</p>
              ) : (
                <ul className="max-h-64 space-y-2 overflow-y-auto">
                  {shiftBookings.map((b) => (
                    <li key={b.id} className={`${LIST_ITEM_CLASS} flex-wrap`}>
                      <span>
                        <span className="font-bold">{b.rider_name}</span>
                        {" · "}
                        {new Date(b.service_date + "T12:00:00").toLocaleDateString("es-AR")}{" "}
                        {formatTime(b.start_time)}–{formatTime(b.end_time)}
                      </span>
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-bold shadow-md ${
                          b.checked_in
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary/30 text-foreground"
                        }`}
                      >
                        {b.checked_in ? "En curso" : "Reservado"}
                        {b.checked_in_at ? " · check-in ✓" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <SectionTitle icon={Clock}>Historial reciente</SectionTitle>
              <Separator className="my-3" />
              {shiftHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin eventos en el período.</p>
              ) : (
                <ul className="max-h-64 space-y-2 overflow-y-auto">
                  {shiftHistory.map((e) => (
                    <li key={e.id} className={`${LIST_ITEM_CLASS} flex-wrap`}>
                      <span>
                        <span className="font-bold">{e.rider_name}</span>
                        {" · "}
                        {new Date(e.service_date + "T12:00:00").toLocaleDateString("es-AR")}{" "}
                        {formatTime(e.start_time)}–{formatTime(e.end_time)}
                      </span>
                      <span className="inline-block rounded-full bg-secondary/30 px-3 py-1 text-xs font-bold text-foreground shadow-md">
                        {e.event_type}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
        </TabsContent>

        <TabsContent value="rendiciones" className="px-2 pb-4 pt-3 sm:px-4">
          <CashSettlementsPendingSection authFetch={authFetch} poolId={poolId} />
        </TabsContent>

        <TabsContent value="liquidaciones" className="px-2 pb-4 pt-3 sm:px-4">
            <div className="**:data-[testid=liquidation-section]:border-0 **:data-[testid=liquidation-section]:p-0">
              <PoolLiquidationsSection
                poolId={poolId}
                isAdmin={!!isAdminHere}
                myBusinessIds={myIds}
                authFetch={authFetch}
              />
            </div>
        </TabsContent>

        {isAdminHere && (
          <TabsContent value="solicitudes" className="space-y-4 px-2 pb-4 pt-3 sm:px-4">
            <div className={SUB_PANEL_CLASS}>
              <SectionTitle icon={UserCircle2}>Solicitudes de ingreso</SectionTitle>
              <Separator className="my-3" />
              <PoolJoinRequestsSection
                poolId={poolId}
                authFetch={authFetch}
                onChanged={onRosterRefresh}
              />
            </div>
          </TabsContent>
        )}

        <TabsContent value="invitaciones" className="space-y-4 px-2 pb-4 pt-3 sm:px-4">
            {isAdminHere ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    className="gap-2 font-bold shadow-lg hover:shadow-xl"
                    disabled={busy}
                    onClick={onGenerateInvite}
                  >
                    <Link2 className="h-4 w-4" />
                    Generar invitación comercio
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-2 font-semibold shadow-md"
                    disabled={busy}
                    onClick={onGenerateRiderInvite}
                  >
                    <UserCircle2 className="h-4 w-4" />
                    Generar invitación repartidor
                  </Button>
                </div>

                {invite && (
                  <div className={`${SUB_PANEL_CLASS} space-y-3 bg-muted/20`}>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Invitación comercio
                    </p>
                    <code className="block break-all text-xs text-muted-foreground">{invite.token}</code>
                    <p className="text-xs text-muted-foreground">
                      Vence: {new Date(invite.expires_at).toLocaleString("es-AR")}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-2 font-semibold shadow-md"
                      onClick={() => onCopyInviteLink(invite.token)}
                    >
                      <Copy className="h-4 w-4" />
                      Copiar enlace
                    </Button>
                  </div>
                )}

                {riderInvite && (
                  <div className={`${SUB_PANEL_CLASS} space-y-3 bg-muted/20`}>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Invitación repartidor (app móvil)
                    </p>
                    <code className="block break-all text-xs text-muted-foreground">
                      {riderInvite.token}
                    </code>
                    <p className="text-xs text-muted-foreground">
                      Vence: {new Date(riderInvite.expires_at).toLocaleString("es-AR")}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-2 font-semibold shadow-md"
                      onClick={() => onCopyRiderInviteLink(riderInvite.token)}
                    >
                      <Copy className="h-4 w-4" />
                      Copiar enlace móvil
                    </Button>
                  </div>
                )}

                {!invite && !riderInvite && (
                  <p className="text-sm text-muted-foreground">
                    Generá un enlace para invitar comercios o repartidores al pool.
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Solo el administrador del pool puede generar invitaciones.
              </p>
            )}
        </TabsContent>
      </Tabs>
    </Card>
  )
}
