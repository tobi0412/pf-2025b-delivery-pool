"use client"

import PoolDailyCashCompensationSection from "@/components/PoolDailyCashCompensationSection"

const POOL_ID = 42

const mockCycles = [
  {
    id: 1,
    pool_id: POOL_ID,
    period_start: "2026-05-19T23:00:00",
    period_end: "2026-05-20T23:00:00",
    status: "AWAITING_INBOUND",
    reconciliation_ok: false,
    created_at: "2026-05-20T23:00:00",
    closed_at: null,
    transfers: [
      {
        id: 101,
        business_id: 11,
        business_name: "Bar B",
        direction: "BUSINESS_TO_ADMIN",
        amount: 8000,
        status: "PROOF_SUBMITTED",
        cash_origin_total: 2000,
        cash_destination_total: 10000,
        net_balance: 8000,
        has_proof: true,
        rejection_reason: null,
        proof_deadline_at: "2026-05-21T23:00:00",
      },
      {
        id: 102,
        business_id: 10,
        business_name: "Café A",
        direction: "ADMIN_TO_BUSINESS",
        amount: 10000,
        status: "PENDING",
        cash_origin_total: 10000,
        cash_destination_total: 0,
        net_balance: -10000,
        has_proof: false,
        rejection_reason: null,
        proof_deadline_at: "2026-05-21T23:00:00",
      },
    ],
    inbound_total: 8000,
    outbound_total: 10000,
    inbound_approved_count: 0,
    inbound_total_count: 1,
    outbound_paid_count: 0,
    outbound_total_count: 1,
  },
]

function mockAuthFetch(path: string, init?: RequestInit): Promise<Response> {
  if (path.includes("/cash-compensation/cycles/1/matrix")) {
    return Promise.resolve(new Response(JSON.stringify(mockCycles[0]), { status: 200 }))
  }
  if (path.endsWith("/cash-compensation/cycles")) {
    return Promise.resolve(new Response(JSON.stringify(mockCycles), { status: 200 }))
  }
  if (path.endsWith("/payout-info")) {
    return Promise.resolve(
      new Response(
        JSON.stringify({
          admin_payout_cbu: "0070123456789012345678",
          admin_payout_alias: "admin.pool",
        }),
        { status: 200 },
      ),
    )
  }
  if (path.includes("/review")) {
    return Promise.resolve(new Response(JSON.stringify({ id: 101, status: "APPROVED" }), { status: 200 }))
  }
  return Promise.resolve(new Response("not found", { status: 404 }))
}

export default function E2eCashCompensationPage() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <PoolDailyCashCompensationSection poolId={POOL_ID} authFetch={mockAuthFetch} />
    </main>
  )
}
