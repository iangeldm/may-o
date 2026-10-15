import type { Page } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { expect, open, test } from "./fixtures"

/*
 * Configuración del escritorio de punta a punta: el diagnóstico y las claves
 * de este equipo (cifradas con safeStorage, nunca en claro en el disco).
 */

test("el diagnóstico revisa el equipo y copia el texto", async ({ page }) => {
  await openSettings(page, "Escritorio")
  await page.getByRole("button", { name: "Revisar" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByText("Servidor local")).toBeVisible()
  await expect(dialog.getByText("Base de Work (SQLite)")).toBeVisible()
  await expect(dialog.getByText("May-O Server")).toBeVisible()
  await expect(dialog.getByText("Espacio en disco")).toBeVisible()
  await dialog.getByRole("button", { name: "Copiar diagnóstico" }).click()
  await expect(dialog.getByText(/Copiado sin rutas personales/)).toBeVisible()
})

test("una clave de este equipo se guarda cifrada", async ({
  page,
  userData
}) => {
  await openSettings(page, "Proveedores")
  const dialog = page.getByRole("dialog")
  await dialog
    .getByRole("button", { name: /^Anthropic Claude\. Sin clave/ })
    .click()
  // El formulario de la clave de este equipo: los de las filas cerradas
  // también están en la página (con `inert`, que Playwright no descarta).
  const form = dialog
    .locator("form")
    .filter({ has: page.getByLabel("Clave de Anthropic") })
    .last()
  await form.getByLabel("Clave de Anthropic").fill("sk-ant-e2e-secreta-1234")
  await form.getByRole("button", { name: "Guardar", exact: true }).click()
  await expect(form.getByText("Guardado en este equipo.")).toBeVisible()
  await expect(dialog.getByText("En este equipo · …1234")).toBeVisible()

  const file = path.join(userData, "provider-keys.json")
  expect(existsSync(file)).toBe(true)
  // Cifrada: la clave no aparece en el archivo.
  expect(readFileSync(file, "utf8")).not.toContain("sk-ant-e2e-secreta")

  await form.getByRole("button", { name: "Quitar de este equipo" }).click()
  await expect(form.getByText("Quitado de este equipo.")).toBeVisible()
  expect(readFileSync(file, "utf8")).not.toContain("anthropic")
})

async function openSettings(page: Page, tab: string) {
  await open(page, "/work/voz")
  await page.getByRole("button", { name: /Prueba E2E/ }).click()
  await page.getByRole("menuitem", { name: "Configuración" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: tab, exact: true })
    .click()
}
