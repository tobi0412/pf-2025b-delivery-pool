import {
  initialOrderHistoryPageState,
  orderHistoryPageReducer,
} from "@/app/(commerce)/orders/history/order-history-page-state"

describe("orderHistoryPageReducer", () => {
  it("resets page when search changes", () => {
    const onPage = orderHistoryPageReducer(initialOrderHistoryPageState, {
      type: "set_page",
      page: 3,
    })
    const next = orderHistoryPageReducer(onPage, {
      type: "set_search",
      search: "av cordoba",
    })
    expect(next.search).toBe("av cordoba")
    expect(next.page).toBe(0)
  })

  it("resets page when sort or status filter changes", () => {
    const onPage = orderHistoryPageReducer(initialOrderHistoryPageState, {
      type: "set_page",
      page: 2,
    })
    expect(
      orderHistoryPageReducer(onPage, { type: "set_sort", sort: "amount_asc" }).page,
    ).toBe(0)
    expect(
      orderHistoryPageReducer(onPage, {
        type: "set_status_filter",
        statusFilter: "cancelled",
      }).page,
    ).toBe(0)
  })

  it("reset_for_business clears pagination and results", () => {
    const loaded = orderHistoryPageReducer(
      {
        ...initialOrderHistoryPageState,
        page: 4,
        totalPages: 5,
        totalElements: 100,
        orders: [{ id: 1 } as never],
        error: "x",
      },
      { type: "reset_for_business" },
    )
    expect(loaded.page).toBe(0)
    expect(loaded.totalPages).toBe(0)
    expect(loaded.totalElements).toBe(0)
    expect(loaded.orders).toEqual([])
    expect(loaded.error).toBeNull()
  })
})
