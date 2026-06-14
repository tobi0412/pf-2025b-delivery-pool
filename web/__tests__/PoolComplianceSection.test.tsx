import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import PoolComplianceSection from "@/components/PoolComplianceSection"

describe("PoolComplianceSection", () => {
  it("muestra eventos de cumplimiento", async () => {
    const authFetch = vi.fn(async () =>
      Response.json({
        items: [
          {
            id: 1,
            rider_id: 10,
            rider_name: "Juan Moto",
            code: "SHIFT_NO_SHOW",
            occurred_at: "2026-05-20T12:00:00",
            metadata_json: null,
          },
        ],
        next_before_id: null,
        has_more: false,
      }),
    )

    render(<PoolComplianceSection poolId={42} authFetch={authFetch} />)

    await waitFor(() => {
      expect(screen.getByText("Juan Moto")).toBeInTheDocument()
    })
    expect(screen.getByText(/no se presentó al turno/i)).toBeInTheDocument()
    expect(authFetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/pools/42/compliance-events"),
    )
  })

  it("muestra error de carga", async () => {
    const authFetch = vi.fn(async () => new Response("fail", { status: 500 }))

    render(<PoolComplianceSection poolId={1} authFetch={authFetch} />)

    await waitFor(() => {
      expect(screen.getByText(/error/i)).toBeInTheDocument()
    })
  })
})
