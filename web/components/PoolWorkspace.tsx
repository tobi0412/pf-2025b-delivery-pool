"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import {
  poolHeaderClass,
  poolListClass,
  poolListRowClass,
  PoolRoleBadge,
  PoolSectionTitle,
  poolShellClass,
  PoolStatChip,
  poolSectionClass,
  PoolTabsList,
  PoolTabsTrigger,
} from "@/components/pool/pool-ui"
import PoolConfigSummarySection from "@/components/PoolConfigSummarySection"
import PoolJoinRequestsSection from "@/components/PoolJoinRequestsSection"
import CashSettlementsPendingSection from "@/components/CashSettlementsPendingSection"
import PoolShiftsDayPanel from "@/components/pool/PoolShiftsDayPanel"
import type { ShiftSlotRow } from "@/lib/pool-shift-slot-utils"
import WhatsAppContactButton from "@/components/WhatsAppContactButton"
import {
  CalendarClock,
  ClipboardList,
  Copy,
  Link2,
  LogOut,
  MapPin,
  Settings2,
  Store,
  UserCircle2,
  Wallet,
  LayoutGrid,
} from "lucide-react"

export type PoolRosterApi = {
  pool: {
    id: number
    name: string
    operation_radius_meters: number | null
    cash_limit_default: number | null
    active: boolean | null
  }
  businesses: { id: number; name: string; phone?: string | null; is_admin?: boolean }[]
  riders: {
    id: number
    name: string
    phone?: string | null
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
  day_of_week: string | null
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
  isAdminAccount?: boolean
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
  onGenerateInvite: (recipientEmail?: string) => void
  onGenerateRiderInvite: (recipientEmail?: string) => void
  inviteNotice?: string | null
  onRemoveFromPool: (kind: "rider" | "business", memberId: number) => void
  onLeavePool: () => void
  onCopyInviteLink: (token: string) => void
  onCopyRiderInviteLink: (token: string) => void
  onRosterRefresh?: () => void
  initialTab?: string
}

const POOL_TABS = ["resumen", "turnos", "rendiciones", "solicitudes", "invitaciones"] as const

export default function PoolWorkspace({
  poolId,
  roster,
  mine,
  isAdminAccount = false,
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
  inviteNotice = null,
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
  const [businessInviteEmail, setBusinessInviteEmail] = useState("")
  const [riderInviteEmail, setRiderInviteEmail] = useState("")

  useEffect(() => {
    if (initialTab && (POOL_TABS as readonly string[]).includes(initialTab)) {
      setActiveTab(initialTab)
    }
  }, [initialTab])

  const myIds = mine.map((b) => b.id)
  const isAdminHere = isAdminAccount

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

  const puedeSalir =
    !isAdminHere &&
    roster &&
    mine.length > 0

  const leaveIsClosingPool = false

  function formatCash(actual: number | null | undefined, limit: number | null | undefined): string {
    const a = actual ?? 0
    const l = limit ?? 0
    return `$${a.toLocaleString("es-AR")} / $${l.toLocaleString("es-AR")}`
  }

  return (
    <Card className={poolShellClass}>
      <div className={poolHeaderClass}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold tracking-tight text-foreground">
                {roster?.pool.name ?? `Pool #${poolId}`}
              </h2>
              {roster?.pool.active === false ? (
                <PoolRoleBadge variant="inactive">Inactivo</PoolRoleBadge>
              ) : null}
              {isAdminHere ? (
                <PoolRoleBadge variant="admin">Administrás este pool</PoolRoleBadge>
              ) : mine.length > 0 ? (
                <PoolRoleBadge variant="member">Mi comercio en el pool</PoolRoleBadge>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <PoolStatChip
                icon={MapPin}
                label="Radio"
                value={formatKm(roster?.pool.operation_radius_meters)}
              />
              <PoolStatChip icon={Store} label="Comercios" value={String(bizCount)} />
              <PoolStatChip icon={UserCircle2} label="Repartidores" value={String(riderCount)} />
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {isAdminHere && (
              <Button size="sm" className="gap-2 font-semibold shadow-md" asChild>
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
                    className="h-9 max-w-[180px] rounded-lg border border-border/70 bg-background px-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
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
                  className="gap-2 font-medium"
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
        <div className="px-3 pt-4 sm:px-5">
          <PoolTabsList>
            <PoolTabsTrigger value="resumen" className="gap-1.5">
              <LayoutGrid className="h-3.5 w-3.5" />
              Resumen
            </PoolTabsTrigger>
            <PoolTabsTrigger value="turnos" className="gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" />
              Turnos
            </PoolTabsTrigger>
            <PoolTabsTrigger value="rendiciones" className="gap-1.5">
              <Wallet className="h-3.5 w-3.5" />
              Rendiciones
            </PoolTabsTrigger>
            {isAdminHere ? (
              <PoolTabsTrigger value="solicitudes" className="gap-1.5">
                <UserCircle2 className="h-3.5 w-3.5" />
                Solicitudes
              </PoolTabsTrigger>
            ) : null}
            <PoolTabsTrigger value="invitaciones" className="gap-1.5">
              <Link2 className="h-3.5 w-3.5" />
              Invitaciones
            </PoolTabsTrigger>
          </PoolTabsList>
        </div>

        <TabsContent value="resumen" className="space-y-8 px-3 pb-5 pt-4 sm:px-5">
            <div className={poolSectionClass}>
              <PoolConfigSummarySection poolId={poolId} authFetch={authFetch} />
            </div>

            <div className="grid gap-8 md:grid-cols-2">
              <div className={poolSectionClass}>
                <PoolSectionTitle icon={Store}>Comercios en el pool</PoolSectionTitle>
                <Separator />
                {!roster || roster.businesses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nadie cargado todavía.</p>
                ) : (
                  <ul className={poolListClass}>
                    {roster.businesses.map((mb) => (
                      <li key={mb.id} className={poolListRowClass}>
                        <span className="truncate font-semibold">{mb.name || `Comercio #${mb.id}`}</span>
                        <span className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <WhatsAppContactButton
                            phone={mb.phone}
                            message={`Hola ${mb.name || "comercio"}, te escribo desde DeliveryPool.`}
                          />
                          {myIds.includes(mb.id) ? (
                            <PoolRoleBadge variant="member">Vos</PoolRoleBadge>
                          ) : null}
                          {isAdminHere ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              disabled={busy}
                              onClick={() => onRemoveFromPool("business", mb.id)}
                            >
                              Quitar
                            </Button>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className={poolSectionClass}>
                <PoolSectionTitle icon={UserCircle2}>Repartidores en el pool</PoolSectionTitle>
                <Separator />
                {!roster || roster.riders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin repartidores.</p>
                ) : (
                  <ul className={poolListClass}>
                    {roster.riders.map((r) => (
                      <li key={r.id} className={`${poolListRowClass} flex-wrap`}>
                        <div className="min-w-0 flex-1 space-y-1">
                          <span className="truncate font-semibold">{r.name}</span>
                          {isAdminHere ? (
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
                          ) : null}
                          {isAdminHere && r.cash_settlement_blocked ? (
                            <Badge variant="destructive" className="text-xs">
                              Rendición bloqueada
                            </Badge>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-1">
                          <WhatsAppContactButton
                            phone={r.phone}
                            message={`Hola ${r.name}, te escribo desde DeliveryPool.`}
                          />
                        {isAdminHere ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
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
                                    },
                                  )
                                  if (res.ok) onRosterRefresh?.()
                                })()
                              }
                            >
                              {r.cash_settlement_blocked ? "Desbloquear" : "Bloquear"}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              disabled={busy}
                              onClick={() => onRemoveFromPool("rider", r.id)}
                            >
                              Quitar
                            </Button>
                          </>
                        ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/25 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Liquidaciones</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Los pagos, saldos y comprobantes ahora viven en una pantalla propia.
                  </p>
                </div>
                <Button size="sm" className="gap-2" asChild>
                  <Link href="/liquidaciones">
                    <ClipboardList className="h-4 w-4" />
                    Abrir liquidaciones
                  </Link>
                </Button>
              </div>
            </div>
        </TabsContent>

        <TabsContent value="turnos" className="px-3 pb-5 pt-4 sm:px-5">
          <PoolShiftsDayPanel
            shiftSlots={shiftSlots}
            shiftBookings={shiftBookings}
            shiftHistory={shiftHistory}
          />
        </TabsContent>

        <TabsContent value="rendiciones" className="px-3 pb-5 pt-4 sm:px-5">
          <CashSettlementsPendingSection authFetch={authFetch} poolId={poolId} />
        </TabsContent>

        {isAdminHere ? (
          <TabsContent value="solicitudes" className="px-3 pb-5 pt-4 sm:px-5">
            <div className={poolSectionClass}>
              <PoolSectionTitle icon={UserCircle2}>Solicitudes de ingreso</PoolSectionTitle>
              <Separator />
              <PoolJoinRequestsSection
                poolId={poolId}
                authFetch={authFetch}
                onChanged={onRosterRefresh}
              />
            </div>
          </TabsContent>
        ) : null}

        <TabsContent value="invitaciones" className="space-y-6 px-3 pb-5 pt-4 sm:px-5">
            {isAdminHere ? (
              <>
                <div className={poolSectionClass}>
                  <PoolSectionTitle icon={Link2}>Invitar al pool</PoolSectionTitle>
                  <Separator />
                  <p className="text-sm text-muted-foreground">
                    Generá enlaces de un solo uso para sumar comercios o repartidores. Podés enviar el
                    enlace por email (opcional) o copiarlo manualmente.
                  </p>
                  {inviteNotice ? (
                    <p className="rounded-lg border border-emerald-300/50 bg-emerald-50/80 px-3 py-2 text-sm text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-950/20 dark:text-emerald-100">
                      {inviteNotice}
                    </p>
                  ) : null}
                  <div className="grid gap-4 pt-1 sm:grid-cols-2">
                    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Comercio
                      </p>
                      <Input
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="Email del comercio (opcional)"
                        value={businessInviteEmail}
                        disabled={busy}
                        onChange={(e) => setBusinessInviteEmail(e.target.value)}
                      />
                      <Button
                        size="sm"
                        className="gap-2 font-semibold shadow-md"
                        disabled={busy}
                        onClick={() => {
                          const email = businessInviteEmail.trim()
                          onGenerateInvite(email || undefined)
                          if (email) setBusinessInviteEmail("")
                        }}
                      >
                        <Link2 className="h-4 w-4" />
                        Generar invitación
                      </Button>
                    </div>
                    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Repartidor
                      </p>
                      <Input
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="Email del repartidor (opcional)"
                        value={riderInviteEmail}
                        disabled={busy}
                        onChange={(e) => setRiderInviteEmail(e.target.value)}
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-2 font-medium"
                        disabled={busy}
                        onClick={() => {
                          const email = riderInviteEmail.trim()
                          onGenerateRiderInvite(email || undefined)
                          if (email) setRiderInviteEmail("")
                        }}
                      >
                        <UserCircle2 className="h-4 w-4" />
                        Generar invitación móvil
                      </Button>
                    </div>
                  </div>
                </div>

                {invite ? (
                  <div className={`${poolSectionClass} border-l-2 border-primary/30 pl-4`}>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Invitación comercio
                    </p>
                    <code className="mt-2 block break-all rounded-md bg-muted/50 px-3 py-2 font-mono text-xs text-muted-foreground">
                      {invite.token}
                    </code>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Vence: {new Date(invite.expires_at).toLocaleString("es-AR")}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2 gap-2 font-medium"
                      onClick={() => onCopyInviteLink(invite.token)}
                    >
                      <Copy className="h-4 w-4" />
                      Copiar enlace
                    </Button>
                  </div>
                ) : null}

                {riderInvite ? (
                  <div className={`${poolSectionClass} border-l-2 border-secondary/40 pl-4`}>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Invitación repartidor (app móvil)
                    </p>
                    <code className="mt-2 block break-all rounded-md bg-muted/50 px-3 py-2 font-mono text-xs text-muted-foreground">
                      {riderInvite.token}
                    </code>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Vence: {new Date(riderInvite.expires_at).toLocaleString("es-AR")}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2 gap-2 font-medium"
                      onClick={() => onCopyRiderInviteLink(riderInvite.token)}
                    >
                      <Copy className="h-4 w-4" />
                      Copiar enlace móvil
                    </Button>
                  </div>
                ) : null}

                {!invite && !riderInvite ? (
                  <p className="text-center text-sm text-muted-foreground">
                    Todavía no generaste invitaciones en esta sesión.
                  </p>
                ) : null}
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
