import { expect, test } from "@playwright/test"

/**
 * REQ 7.2 — UI de distribución al cierre (costos por comercio + honorarios riders).
 * Usa fixture `/e2e/liquidaciones` con API mockeada; no requiere backend ni login.
 */
test.describe("REQ 7.2 distribución al cierre", () => {
  test("muestra costos por comercio y honorarios sin banner de preview", async ({ page }) => {
    await page.goto("/e2e/liquidaciones")

    await expect(page.getByTestId("liquidation-section")).toBeVisible()
    await expect(page.getByTestId("liquidation-preview-banner")).toHaveCount(0)

    const businessCosts = page.getByTestId("liquidation-business-costs")
    await expect(businessCosts.getByRole("columnheader", { name: "Entregas" })).toBeVisible()
    await expect(businessCosts.getByRole("columnheader", { name: "Total" })).toBeVisible()
    const costsA = businessCosts.getByRole("row", { name: /Comercio A/ }).getByRole("cell")
    const costsB = businessCosts.getByRole("row", { name: /Comercio B/ }).getByRole("cell")
    await expect(costsA.nth(1)).toHaveText("2")
    await expect(costsA.last()).toHaveText("$ 12.000,00")
    await expect(costsB.nth(1)).toHaveText("1")
    await expect(costsB.last()).toHaveText("$ 10.000,00")

    const riderHonorarios = page.getByTestId("liquidation-rider-honorarios")
    await expect(riderHonorarios.getByRole("columnheader", { name: "Neto" })).toBeVisible()
    const rider = riderHonorarios.getByRole("row", { name: /Juan Moto/ })
    await expect(rider.getByRole("cell").last()).toHaveText("$ 16.000,00")

    await expect(page.getByText("Cerrada", { exact: true })).toBeVisible()
    await expect(page.getByText("Costo total pool")).toContainText("cuadra")
  })

  test("tab Balance de efectivo muestra filas y CBU del admin", async ({ page }) => {
    await page.goto("/e2e/liquidaciones")

    await page.getByRole("button", { name: "Balance de efectivo" }).click()

    const cashPanel = page.getByTestId("liquidation-cash-balances")
    await expect(cashPanel).toBeVisible()
    await expect(cashPanel).toContainText("Café A")
    await expect(cashPanel).toContainText("Bar B")
    await expect(cashPanel).toContainText("Te corresponde recibir")
    await expect(cashPanel).toContainText("Debes transferir")
    await expect(cashPanel).toContainText("0070123456789012345678")
    await expect(page.getByRole("button", { name: "Copiar" })).toBeVisible()
  })
})
