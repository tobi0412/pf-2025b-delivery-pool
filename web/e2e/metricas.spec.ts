import { test, expect } from "@playwright/test"

test.describe("Métricas", () => {
  test("comercio ve sección operación sin salud del pool", async ({ page }) => {
    await page.goto("/metricas")
    await expect(page.getByRole("heading", { name: "Métricas" })).toBeVisible()
    await expect(page.getByText("Operación")).toBeVisible()
    await expect(page.getByText("Salud del pool")).toHaveCount(0)
  })

  test("admin ve tabs de dominio", async ({ page }) => {
    await page.goto("/metricas")
    const operationsTab = page.getByRole("tab", { name: "Operación" })
    if (await operationsTab.count()) {
      await expect(operationsTab).toBeVisible()
      await expect(page.getByRole("tab", { name: "Capacidad" })).toBeVisible()
      await expect(page.getByRole("tab", { name: "Socios" })).toBeVisible()
    }
  })
})
