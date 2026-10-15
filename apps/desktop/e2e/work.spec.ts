import type { ElectronApplication, Page } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { FAKE_MODEL } from "./fake-model"
import { expect, open, test } from "./fixtures"

/*
 * Work de punta a punta en Electron con el modelo guionado y sin conexión
 * (no hay May-O Server): responder, aprobar y rechazar, deshacer, el modo
 * Plan, el modo compacto y el lanzador rápido.
 */

test("responde con el modelo local sin May-O Server", async ({
  page,
  model
}) => {
  model.script([{ text: "Hola desde el modelo local." }])
  await open(page, "/work/voz")
  await send(page, "hola")
  await expect(page.getByText("Hola desde el modelo local.")).toBeVisible()
})

test("aprobar un comando lo corre", async ({ app, page, model, workspace }) => {
  await newProject(app, page, workspace)
  model.script([
    {
      tools: [
        {
          name: "sh_run",
          input: { command: "Set-Content -Path aprobado.txt -Value si" }
        }
      ]
    },
    { text: "Comando listo." }
  ])
  await send(page, "crea aprobado.txt")
  await page.getByRole("button", { name: "Sí", exact: true }).click()
  await expect(page.getByText("Comando listo.")).toBeVisible()
  expect(readFileSync(path.join(workspace, "aprobado.txt"), "utf8")).toContain(
    "si"
  )
})

test("rechazar un comando no lo corre", async ({
  app,
  page,
  model,
  workspace
}) => {
  await newProject(app, page, workspace)
  model.script([
    {
      tools: [
        {
          name: "sh_run",
          input: { command: "Set-Content -Path rechazado.txt -Value no" }
        }
      ]
    },
    { text: "Entendido, no lo hice." }
  ])
  await send(page, "crea rechazado.txt")
  await page.getByRole("button", { name: "No", exact: true }).click()
  await expect(page.getByText("Entendido, no lo hice.")).toBeVisible()
  expect(existsSync(path.join(workspace, "rechazado.txt"))).toBe(false)
})

test("deshacer devuelve la carpeta a como estaba", async ({
  app,
  page,
  model,
  workspace
}) => {
  await newProject(app, page, workspace)
  model.script([
    {
      tools: [
        {
          name: "fs_write",
          input: { path: "borrador.txt", content: "lo escribió el agente" }
        }
      ]
    },
    { text: "Escribí borrador.txt." }
  ])
  await send(page, "escribe un borrador")
  await expect(page.getByText("Escribí borrador.txt.")).toBeVisible()
  const file = path.join(workspace, "borrador.txt")
  expect(existsSync(file)).toBe(true)

  await page.getByTitle("Deshacer los cambios del último pedido").click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: "Deshacer", exact: true }).click()
  await expect(dialog.getByText("Listo, deshecho")).toBeVisible()
  expect(existsSync(file)).toBe(false)
})

test("en Plan presenta el plan y se ejecuta al elegir", async ({
  app,
  page,
  model,
  workspace
}) => {
  await newProject(app, page, workspace)
  await page.getByRole("button", { name: /^Modo: / }).click()
  await page.getByRole("menuitem", { name: /Plan/ }).click()
  model.script([
    {
      tools: [
        {
          name: "plan_exit",
          input: {
            plan: "1. Crear plan.txt con un saludo.\n2. Verificar que exista."
          }
        }
      ]
    },
    {
      tools: [
        { name: "fs_write", input: { path: "plan.txt", content: "hola" } }
      ]
    },
    { text: "Plan ejecutado." }
  ])
  await send(page, "planea un saludo")
  await expect(page.getByText("Crear plan.txt con un saludo.")).toBeVisible()
  // En Plan no cambia nada hasta que la persona elige.
  expect(existsSync(path.join(workspace, "plan.txt"))).toBe(false)
  await page.getByRole("button", { name: "Ejecutar en Manual" }).click()
  await expect(page.getByText("Plan ejecutado.")).toBeVisible()
  expect(readFileSync(path.join(workspace, "plan.txt"), "utf8")).toBe("hola")
})

test("modo compacto achica la ventana y la deja encima", async ({
  app,
  page
}) => {
  await open(page, "/work/voz")
  await page.getByRole("button", { name: "Modo compacto" }).first().click()
  await expect
    .poll(() => mainWindow(app, (window) => window.getBounds().width))
    .toBe(440)
  expect(await mainWindow(app, (window) => window.isAlwaysOnTop())).toBe(true)
  await page.getByRole("button", { name: "Salir del modo compacto" }).click()
  await expect
    .poll(() => mainWindow(app, (window) => window.getBounds().width))
    .toBeGreaterThan(440)
})

test("el lanzador rápido manda la pregunta a la ventana principal", async ({
  app,
  page
}) => {
  await open(page, "/work/voz")
  await app.evaluate(({ BrowserWindow }) => {
    const quick = BrowserWindow.getAllWindows().find((window) =>
      window.webContents.getURL().endsWith("/quick")
    )
    quick?.show()
  })
  const isQuick = (window: Page) => new URL(window.url()).pathname === "/quick"
  await expect.poll(() => app.windows().some(isQuick)).toBe(true)
  const quick = app.windows().find(isQuick)!
  await quick.getByPlaceholder("Pregúntale a May-O").fill("¿qué hora es?")
  const asked = page.waitForURL(/q=%C2%BFqu%C3%A9|signin/)
  await quick.getByPlaceholder("Pregúntale a May-O").press("Enter")
  await asked
})

/** Escribe y manda un mensaje cuando el modelo local ya está elegido. */
async function send(page: Page, text: string) {
  // El modelo local aparece cuando la app termina de buscar los de este equipo.
  await expect(
    page.getByRole("button", { name: new RegExp(`Modelo: ${FAKE_MODEL}`) })
  ).toBeVisible()
  await page.getByLabel("Mensaje").fill(text)
  await page.getByLabel("Mensaje").press("Enter")
}

test("la terminal integrada corre comandos en la carpeta del proyecto", async ({
  app,
  page,
  workspace
}) => {
  await newProject(app, page, workspace)
  await page.getByRole("button", { name: "Mostrar la terminal" }).click()
  const terminal = page.getByRole("region", { name: "Terminal" })
  await expect(terminal.getByRole("tab")).toHaveCount(1)
  await terminal.locator(".xterm").click()
  await page.keyboard.type("Set-Content -Path desde-terminal.txt -Value hola")
  await page.keyboard.press("Enter")
  await expect
    .poll(() => existsSync(path.join(workspace, "desde-terminal.txt")), {
      timeout: 20_000
    })
    .toBe(true)

  // Otra pestaña; cerrarla deja la primera.
  await terminal.getByRole("button", { name: "Nueva consola" }).click()
  await expect(terminal.getByRole("tab")).toHaveCount(2)
  await terminal.getByRole("button", { name: /^Cerrar .* 2$/ }).click()
  await expect(terminal.getByRole("tab")).toHaveCount(1)

  // Ctrl+J la esconde aunque el foco esté en la consola, y sigue viva.
  await terminal.locator(".xterm").click()
  await page.keyboard.press("Control+j")
  await expect(terminal).toBeHidden()
  await page.getByRole("button", { name: "Mostrar la terminal" }).click()
  await expect(
    page
      .getByRole("region", { name: "Terminal" })
      .getByText("desde-terminal.txt")
  ).toBeVisible()
})

test("revisión: ver el diff de un archivo y revertir un bloque", async ({
  app,
  page,
  workspace
}) => {
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: workspace, encoding: "utf8" })
  git("init", "-q")
  git("config", "user.email", "e2e@mayo.test")
  git("config", "user.name", "Prueba")
  git("config", "core.autocrlf", "false")
  const file = path.join(workspace, "notas.txt")
  writeFileSync(file, "uno\ndos\ntres\n")
  git("add", ".")
  git("commit", "-q", "-m", "inicio")
  writeFileSync(file, "uno\nDOS\ntres\n")

  await newProject(app, page, workspace)
  await page.getByRole("button", { name: "Revisar los cambios" }).click()
  const panel = page.getByRole("complementary", { name: "Revisión" })
  await panel
    .getByRole("button", { name: /notas\.txt/ })
    .first()
    .click()
  await expect(panel.getByText("DOS", { exact: true })).toBeVisible()
  await panel.getByRole("button", { name: "Revertir", exact: true }).click()
  await expect.poll(() => readFileSync(file, "utf8")).toBe("uno\ndos\ntres\n")
  await expect(panel.getByText("Sin cambios")).toBeVisible()

  // El árbol muestra el archivo y lo abre (ya sin cambios: solo lectura).
  await panel.getByRole("tab", { name: "Archivos" }).click()
  await panel.getByRole("button", { name: "notas.txt" }).click()
  await expect(panel.getByText("tres").first()).toBeVisible()
})

test("worktree: trabajar aparte, traer los cambios y quitarlo", async ({
  app,
  page,
  model,
  workspace,
  userData
}) => {
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: workspace, encoding: "utf8" })
  git("init", "-q")
  git("config", "user.email", "e2e@mayo.test")
  git("config", "user.name", "Prueba")
  writeFileSync(path.join(workspace, "README.md"), "Tienda\n")
  git("add", ".")
  git("commit", "-q", "-m", "inicio")

  await newProject(app, page, workspace)
  await page.getByRole("button", { name: "En la carpeta" }).click()
  await page.getByRole("menuitem", { name: /Worktree aparte/ }).click()
  await expect(
    page.getByRole("button", { name: "Worktree aparte" })
  ).toBeVisible()

  model.script([
    {
      tools: [
        { name: "fs_write", input: { path: "precios.txt", content: "café 2" } }
      ]
    },
    { text: "Agregué los precios." }
  ])
  await send(page, "agrega los precios")
  await expect(page.getByText("Agregué los precios.")).toBeVisible()

  // Escribió en el worktree (con su rama), no en la carpeta del proyecto.
  const chip = page.getByRole("button", { name: "Worktree", exact: true })
  await expect(chip).toBeVisible()
  expect(existsSync(path.join(workspace, "precios.txt"))).toBe(false)
  await expect(page.getByText(/^mayo\/agrega-los-precios-/)).toBeVisible()
  const worktrees = path.join(userData, "worktrees")
  expect(existsSync(worktrees)).toBe(true)

  // Traer los cambios: llegan sin commit a la carpeta del proyecto.
  await chip.click()
  await page.getByRole("menuitem", { name: /Traer los cambios/ }).click()
  await expect(page.getByText(/1 archivo en .*sin commit/)).toBeVisible()
  expect(readFileSync(path.join(workspace, "precios.txt"), "utf8")).toBe(
    "café 2"
  )

  // Quitarlo: la conversación sigue en la carpeta del proyecto.
  await chip.click()
  await page.getByRole("menuitem", { name: /Quitar el worktree/ }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: "Quitar" }).click()
  await expect(dialog).toBeHidden()
  await expect(chip).toBeHidden()
  await expect(page.getByText("Worktree quitado.")).toBeVisible()
})

test("volver a un mensaje con los archivos y bifurcar", async ({
  app,
  page,
  model,
  workspace
}) => {
  execFileSync("git", ["init", "-q"], { cwd: workspace })
  await newProject(app, page, workspace)
  model.script([
    { tools: [{ name: "fs_write", input: { path: "uno.txt", content: "1" } }] },
    { text: "Creé uno.txt." },
    { tools: [{ name: "fs_write", input: { path: "dos.txt", content: "2" } }] },
    { text: "Creé dos.txt." }
  ])
  await send(page, "crea uno")
  await expect(page.getByText("Creé uno.txt.")).toBeVisible()
  await send(page, "crea dos")
  await expect(page.getByText("Creé dos.txt.")).toBeVisible()
  expect(existsSync(path.join(workspace, "dos.txt"))).toBe(true)

  // Volver al segundo mensaje: se va dos.txt, uno.txt queda.
  await page.getByRole("button", { name: "Volver aquí" }).last().click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByText(/dos\.txt/)).toBeVisible()
  await dialog.getByRole("button", { name: "Volver con los archivos" }).click()
  await expect(dialog).toBeHidden()
  expect(existsSync(path.join(workspace, "dos.txt"))).toBe(false)
  expect(existsSync(path.join(workspace, "uno.txt"))).toBe(true)
  await expect(page.getByText("Creé dos.txt.")).toBeHidden()
  await expect(page.getByLabel("Mensaje")).toHaveValue("crea dos")

  // Bifurcar desde la primera respuesta: otra conversación con ella.
  const before = page.url()
  await page.getByRole("button", { name: "Bifurcar desde aquí" }).click()
  await expect.poll(() => page.url()).not.toBe(before)
  await expect(page.getByText("Creé uno.txt.")).toBeVisible()
  await expect(page.getByText(/· bifurcación/).first()).toBeVisible()
})

/** Un proyecto nuevo en `folder` (el diálogo del sistema responde solo). */
async function newProject(
  app: ElectronApplication,
  page: Page,
  folder: string
) {
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [dir]
    })) as typeof dialog.showOpenDialog
  }, folder)
  await open(page, "/work")
  await page
    .getByRole("button", { name: "Nuevo proyecto (elegir carpeta)" })
    .click()
  // Al cambiar de página, el saludo puede estar dos veces un instante.
  await expect(
    page.getByText(`¿Qué hacemos en ${path.basename(folder)}?`).first()
  ).toBeVisible()
}

/** Algo de la ventana principal de Electron (la que no es lanzador, HUD ni asistente). */
function mainWindow<T>(
  app: ElectronApplication,
  read: (window: Electron.BrowserWindow) => T
): Promise<T> {
  return app.evaluate(({ BrowserWindow }, source) => {
    const pick = new Function("window", `return (${source})(window)`) as (
      window: Electron.BrowserWindow
    ) => T
    const main = BrowserWindow.getAllWindows().find((window) => {
      const url = window.webContents.getURL()
      return (
        !/\/(quick|hud|assistant)$/.test(url) && window.getBounds().width > 0
      )
    })
    if (!main) throw new Error("Sin ventana principal")
    return pick(main)
  }, read.toString())
}
