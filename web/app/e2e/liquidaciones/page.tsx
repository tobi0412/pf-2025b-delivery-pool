"use client"

import PoolLiquidationsSection from "@/components/PoolLiquidationsSection"

const POOL_ID = 42
const LIQUIDATION_ID = 7

const mockLiquidations = [
  {
    id: LIQUIDATION_ID,
    pool_id: POOL_ID,
    period_start: "2026-05-11T00:00:00",
    period_end: "2026-05-17T23:59:59",
    status: "CLOSED",
    created_at: "2026-05-18T10:00:00",
    closed_at: "2026-05-18T10:05:00",
  },
]

const mockHonorarios = {
  preview: false,
  pool_total_cost: 48000,
  reconciliation_ok: true,
  riders: [
    {
      rider_id: 1,
      rider_name: "Juan Moto",
      hours_billed: 2,
      gross_honorarium: 16000,
      penalties_total: 0,
      bonuses_total: 0,
      cash_compensation: 0,
      net_honorarium: 16000,
      slots_completed: 1,
    },
  ],
  businesses: [
    {
      business_id: 10,
      business_name: "Comercio A",
      deliveries_count: 2,
      equal_share: 8000,
      dynamic_share: 4000,
      total_cost: 12000,
    },
    {
      business_id: 11,
      business_name: "Comercio B",
      deliveries_count: 1,
      equal_share: 8000,
      dynamic_share: 2000,
      total_cost: 10000,
    },
  ],
  adjustments: [],
}

const mockSummary = {
  liquidation_id: LIQUIDATION_ID,
  pool_id: POOL_ID,
  orders_delivered_count: 3,
  cash_collected_total: 3000,
  cash_settled_total: 3000,
}

const mockCashBalances = {
  preview: false,
  reconciliation_ok: false,
  pool_cash_collected_total: 12000,
  pool_cash_settled_confirmed_total: 10000,
  lines: [
    {
      business_id: 10,
      business_name: "Café A",
      cash_origin_total: 10000,
      cash_destination_total: 0,
      net_balance: -10000,
      action: "RECEIVE_FROM_ADMIN",
    },
    {
      business_id: 11,
      business_name: "Bar B",
      cash_origin_total: 2000,
      cash_destination_total: 10000,
      net_balance: 8000,
      action: "PAY_TO_ADMIN",
    },
  ],
}

const mockPayoutInfo = {
  admin_payout_cbu: "0070123456789012345678",
  admin_payout_alias: "pool.admin.test",
}

async function mockAuthFetch(path: string): Promise<Response> {
  if (path === `/api/liquidations/pool/${POOL_ID}`) {
    return new Response(JSON.stringify(mockLiquidations), { status: 200 })
  }
  if (path === `/api/liquidations/${LIQUIDATION_ID}/rider-pay`) {
    return new Response(JSON.stringify(mockHonorarios), { status: 200 })
  }
  if (path === `/api/liquidations/${LIQUIDATION_ID}/summary`) {
    return new Response(JSON.stringify(mockSummary), { status: 200 })
  }
  if (path === `/api/liquidations/${LIQUIDATION_ID}/cash-balances/matrix`) {
    return new Response(JSON.stringify(mockCashBalances), { status: 200 })
  }
  if (path === `/api/pools/${POOL_ID}/payout-info`) {
    return new Response(JSON.stringify(mockPayoutInfo), { status: 200 })
  }
  if (path === `/api/pools/${POOL_ID}/roster`) {
    return new Response(JSON.stringify({ riders: [{ id: 1, name: "Juan Moto" }] }), { status: 200 })
  }
  return new Response("not found", { status: 404 })
}

/** Página fixture para E2E REQ 7.2 (distribución tras cierre). */
export default function E2eLiquidacionesPage() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-4 text-lg font-semibold">E2E — liquidación cerrada</h1>
      <PoolLiquidationsSection
        poolId={POOL_ID}
        isAdmin
        myBusinessIds={[]}
        authFetch={mockAuthFetch}
      />
    </main>
  )
}
