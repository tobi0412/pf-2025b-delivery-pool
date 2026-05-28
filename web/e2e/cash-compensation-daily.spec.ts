import { expect, test } from "@playwright/test"

test.describe("Compensación diaria spec 022", () => {
  test("matriz admin muestra transferencias y acciones", async ({ page }) => {
    await page.goto("/e2e/cash-compensation")

    const section = page.getByTestId("daily-cash-compensation-section")
    await expect(section).toBeVisible()
    await expect(section).toContainText("Bar B")
    await expect(section).toContainText("Café A")
    await expect(section).toContainText("En revisión")
    await expect(section.getByRole("button", { name: "Aprobar" })).toBeVisible()
    await expect(section).toContainText("0070123456789012345678")
  })
})
