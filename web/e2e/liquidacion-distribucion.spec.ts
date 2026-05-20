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
    await expect(businessCosts).toContainText("Comercio A")
    await expect(businessCosts).toContainText("Comercio B")
    await expect(businessCosts).toContainText("2 entregas")
    await expect(businessCosts).toContainText("total")

    const riderHonorarios = page.getByTestId("liquidation-rider-honorarios")
    await expect(riderHonorarios).toContainText("Juan Moto")
    await expect(riderHonorarios).toContainText("neto")

    await expect(page.getByText("CLOSED")).toBeVisible()
    await expect(page.getByText("Costo total pool")).toContainText("cuadra")
  })
})
