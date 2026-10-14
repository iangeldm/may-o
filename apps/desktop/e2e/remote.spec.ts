import { readFileSync } from "node:fs"
import path from "node:path"
import { REMOTE_PORT, REMOTE_TOKEN, startFakeRemote } from "./fake-remote"
import { expect, open, test } from "./fixtures"

/*
 * Instancia remota de punta a punta contra un `mayo serve` falso: agregar tu
 * servidor (token cifrado), probar la conexión, «Conectar Telegram» con QR y
 * hablar con su agente desde Work.
 */

test("agregar tu servidor, conectar Telegram y hablar con su agente", async ({
  page,
  userData
}) => {
  const remote = await startFakeRemote()
  try {
    await open(page, "/work/voz")
    await page.getByRole("button", { name: /Prueba E2E/ }).click()
    await page.getByRole("menuitem", { name: "Configuración" }).click()
    const dialog = page.getByRole("dialog")
    await dialog
      .getByRole("button", { name: "Instancia remota", exact: true })
      .click()

    await dialog
      .getByLabel("Dirección del servidor")
      .fill(`http://127.0.0.1:${REMOTE_PORT}/v1/`)
    await dialog.getByLabel("Token", { exact: true }).fill(REMOTE_TOKEN)
    await dialog.getByLabel("Nombre", { exact: true }).fill("Mi VPS")
    await dialog.getByRole("button", { name: "Guardar y probar" }).click()
    await expect(dialog.getByText("Conectado · v9.9.9")).toBeVisible()
    await expect(dialog.getByText(/Entraste como Ana/)).toBeVisible()

    // Cifrado: el token no aparece en el archivo.
    const saved = readFileSync(
      path.join(userData, "remote-instance.json"),
      "utf8"
    )
    expect(saved).toContain(`http://127.0.0.1:${REMOTE_PORT}`)
    expect(saved).not.toContain(REMOTE_TOKEN)

    await dialog.getByRole("button", { name: "Conectar Telegram" }).click()
    await expect(
      dialog.getByRole("img", { name: /QR para abrir el bot/ })
    ).toBeVisible()
    await expect(dialog.getByText("ABCD2345", { exact: true })).toBeVisible()

    await dialog.getByRole("link", { name: "Hablar con tu agente" }).click()
    await page.getByRole("button", { name: "Nueva conversación" }).click()
    await expect(page.getByText("¿Qué hacemos en Mi VPS?")).toBeVisible()
    await page.getByLabel("Mensaje").fill("hola servidor")
    await page.getByLabel("Mensaje").press("Enter")
    await expect(page.getByText("Hola desde tu servidor.")).toBeVisible()
    expect(remote.turns).toEqual([{ text: "hola servidor" }])
  } finally {
    await remote.close()
  }
})
