import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import PoolDailyCashCompensationSection from "@/components/PoolDailyCashCompensationSection"

const mockCycles = [
  {
    id: 1,
    pool_id: 42,
    period_start: "2026-05-19T23:00:00",
    period_end: "2026-05-20T23:00:00",
    status: "AWAITING_INBOUND",
    reconciliation_ok: false,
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
        proof_uploaded_at: null,
        rejection_reason: null,
        proof_deadline_at: "2026-05-21T23:00:00",
      },
    ],
    inbound_approved_count: 0,
    inbound_total_count: 1,
    outbound_paid_count: 0,
    outbound_total_count: 0,
  },
]

describe("PoolDailyCashCompensationSection", () => {
  it("renderiza matriz de compensación diaria", async () => {
    const authFetch = vi.fn(async (path: string) => {
      if (path.includes("/matrix")) {
        return Response.json(mockCycles[0])
      }
      if (path.endsWith("/cycles")) {
        return Response.json(mockCycles)
      }
      if (path.endsWith("/payout-info")) {
        return Response.json({
          admin_payout_cbu: "0070123456789012345678",
          admin_payout_alias: "admin.pool",
        })
      }
      return new Response("not found", { status: 404 })
    })

    render(
      <PoolDailyCashCompensationSection poolId={42} authFetch={authFetch} />,
    )

    await waitFor(() => {
      expect(screen.getByText("Bar B")).toBeInTheDocument()
    })
    expect(screen.getByTestId("daily-cash-compensation-section")).toBeInTheDocument()
  })
})
