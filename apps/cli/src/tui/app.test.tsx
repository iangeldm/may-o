import { render } from "ink-testing-library"
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import type { ResolvedModel } from "../models"
import { openSession } from "../session"
import { App } from "./app"

/*
 * La TUI con el modelo guionado: se escribe como en la terminal y se mira
 * lo que queda en pantalla.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-tui-"))
beforeAll(() => {
  process.env.MAYO_HOME = path.join(root, "home")
})
afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

let counter = 0
function mount(script: ScriptStep[]) {
  counter += 1
  const folder = path.join(root, `w${counter}`)
  mkdirSync(folder, { recursive: true })
  const session = openSession({ folder, mode: "manual" })
  const resolved: ResolvedModel = {
    model: scriptedModel(script),
    id: "anthropic:claude-test",
    source: "anthropic",
    modelId: "claude-test",
    direct: true
  }
  const app = render(
    <App
      session={session}
      resolved={resolved}
      config={{}}
    />
  )
  last = () => app.lastFrame() ?? ""
  return { app, folder, session }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 30))

async function type(app: ReturnType<typeof render>, text: string) {
  for (const char of text) {
    app.stdin.write(char)
    await tick()
  }
}

let last = () => ""

async function until(check: () => boolean, ms = 5000) {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > ms)
      throw new Error(`No llegó a tiempo:
${last()}`)
    await tick()
  }
}

describe("TUI", () => {
  it("escribe una pregunta y muestra la respuesta", async () => {
    const { app } = mount([{ text: "¡Hola! Soy mayo." }])
    await type(app, "hola")
    app.stdin.write("\r")
    await until(() => app.lastFrame()?.includes("¡Hola! Soy mayo.") ?? false)
    expect(app.lastFrame()).toContain("anthropic:claude-test")
    app.unmount()
  })

  it("pide permiso y corre el comando al aceptar con «s»", async () => {
    const { app, folder } = mount([
      {
        tools: [
          {
            name: "sh_run",
            input: {
              command: `node -e "require('fs').writeFileSync('ok.txt','1')"`
            }
          }
        ]
      },
      { text: "Hecho." }
    ])
    await type(app, "crea ok.txt")
    app.stdin.write("\r")
    await until(() => app.lastFrame()?.includes("¿Permitir?") ?? false)
    expect(app.lastFrame()).toContain("$ node -e")
    // Los oyentes de teclado se cambian en un efecto, tras pintar.
    await tick()
    app.stdin.write("s")
    await until(() => app.lastFrame()?.includes("Hecho.") ?? false, 15_000)
    expect(existsSync(path.join(folder, "ok.txt"))).toBe(true)
    app.unmount()
  }, 30_000)

  it("/help y /mode los resuelve la terminal", async () => {
    const { app, session } = mount([{ text: "no debería hablar" }])
    await type(app, "/help")
    app.stdin.write("\r")
    await until(() => app.lastFrame()?.includes("/undo") ?? false)
    await type(app, "/mode auto")
    app.stdin.write("\r")
    await until(() => app.lastFrame()?.includes("Modo: auto") ?? false)
    expect(session.store.thread(session.threadId)?.permissionMode).toBe("auto")
    app.unmount()
  })
})
