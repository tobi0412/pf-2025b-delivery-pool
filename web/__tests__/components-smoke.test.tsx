import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { PageHeader } from "@/components/PageHeader"
import WhatsAppContactButton from "@/components/WhatsAppContactButton"
import { InfiniteScrollPanel } from "@/components/InfiniteScrollPanel"
import PaymentObligationCard from "@/components/PaymentObligationCard"

describe("componentes de dominio (smoke)", () => {
  it("PageHeader renderiza título y botón volver", async () => {
    const onBack = vi.fn()
    render(<PageHeader title="Pedidos" description="Listado" onBack={onBack} />)
    expect(screen.getByText("Pedidos")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: /volver/i }))
    expect(onBack).toHaveBeenCalled()
  })

  it("WhatsAppContactButton abre enlace con teléfono válido", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null)
    render(<WhatsAppContactButton phone="5491112345678" label="Chat" />)
    await userEvent.click(screen.getByRole("button", { name: "Chat" }))
    expect(open).toHaveBeenCalled()
    open.mockRestore()
  })

  it("WhatsAppContactButton no renderiza sin teléfono", () => {
    const { container } = render(<WhatsAppContactButton phone={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("InfiniteScrollPanel muestra fin de listado", () => {
    render(
      <InfiniteScrollPanel hasMore={false} loadingMore={false} onLoadMore={() => {}}>
        <p>Item</p>
      </InfiniteScrollPanel>,
    )
    expect(screen.getByText("Item")).toBeInTheDocument()
    expect(screen.getByText("Fin del listado")).toBeInTheDocument()
  })

  it("PaymentObligationCard muestra monto pendiente", () => {
    render(
      <PaymentObligationCard
        title="Efectivo pendiente"
        subtitle="Comercio A"
        amount={1500}
        status="PENDING"
      />,
    )
    expect(screen.getByText("Efectivo pendiente")).toBeInTheDocument()
    expect(screen.getByText("Comercio A")).toBeInTheDocument()
  })
})
