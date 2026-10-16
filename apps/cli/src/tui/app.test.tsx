import { render } from "ink-testing-library"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import { localBackend } from "../backend"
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
function mount(script: ScriptStep[] | null) {
  counter += 1
  const folder = path.join(root, `w${counter}`)
  mkdirSync(folder, { recursive: true })
  const session = openSession({ folder, mode: "manual" })
  const resolved: ResolvedModel | null = script
    ? {
        model: scriptedModel(script),
        id: "anthropic:claude-test",
        source: "anthropic",
        modelId: "claude-test",
        direct: true
      }
    : null
  const app = render(
    <App
      backend={localBackend(session)}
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

const sees = (text: string) => () => last().includes(text)

describe("TUI", () => {
  it("sin modelo abre igual y ofrece conectar (sin pedir una clave)", async () => {
    const { app } = mount(null)
    await until(sees("Conecta un modelo para empezar"))
    expect(last()).toContain("Entrar con May-O en el navegador")
    expect(last()).toContain("Conectar un proveedor")
    expect(last()).not.toContain("Clave:")
    // Enter en «Conectar un proveedor» abre /providers.
    await tick()
    app.stdin.write("\u001B[B")
    await tick()
    app.stdin.write("\r")
    await until(sees("Proveedores"))
    await until(sees("Anthropic"), 8000)
    app.unmount()
  })

  it("escribe una pregunta y muestra la respuesta en markdown", async () => {
    const { app } = mount([{ text: "¡Hola! Soy **mayo**." }])
    await until(sees("Pregunta o pide algo"))
    await type(app, "hola")
    app.stdin.write("\r")
    await until(sees("¡Hola! Soy mayo."))
    expect(last()).toContain("claude-test")
    expect(last()).toContain("Código")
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
    await until(sees("Pregunta o pide algo"))
    await type(app, "crea ok.txt")
    app.stdin.write("\r")
    await until(sees("¿Lo dejo hacer esto?"))
    expect(last()).toContain("$ node -e")
    // Los oyentes de teclado se cambian en un efecto, tras pintar.
    await tick()
    app.stdin.write("s")
    await until(sees("Hecho."), 15_000)
    expect(existsSync(path.join(folder, "ok.txt"))).toBe(true)
    app.unmount()
  }, 30_000)

  it("/mode y la paleta los resuelve la terminal (no van al modelo)", async () => {
    const { app, session } = mount([{ text: "no debería hablar" }])
    await until(sees("Pregunta o pide algo"))
    await type(app, "/mode auto")
    app.stdin.write("\r")
    await until(sees("Modo: auto"))
    expect(session.store.thread(session.threadId)?.permissionMode).toBe("auto")
    await type(app, "/help")
    // La sugerencia de /help se elige con Enter y abre la paleta.
    app.stdin.write("\r")
    await until(sees("Comandos"))
    await tick()
    await type(app, "prov")
    await until(sees("/providers"))
    expect(last()).not.toContain("no debería hablar")
    app.unmount()
  })

  it("un comando que no existe avisa y sugiere el parecido", async () => {
    const { app } = mount([{ text: "no debería hablar" }])
    await until(sees("Pregunta o pide algo"))
    await type(app, "/provders")
    // Esc cierra las sugerencias para mandar lo escrito tal cual.
    app.stdin.write("\u001B")
    await tick()
    app.stdin.write("\r")
    await until(sees("¿Quisiste decir /providers?"))
    expect(last()).not.toContain("no debería hablar")
    app.unmount()
  })

  it("«!» corre un comando en la carpeta y lo adjunta al siguiente mensaje", async () => {
    const { app, session } = mount([{ text: "Vi la salida." }])
    await until(sees("Pregunta o pide algo"))
    await type(app, "!")
    await until(sees("Un comando para esta carpeta"))
    await type(app, "echo hola-terminal")
    app.stdin.write("\r")
    await until(sees("listo"), 15_000)
    expect(last()).toContain("hola-terminal")
    await type(app, "¿qué salió?")
    app.stdin.write("\r")
    await until(sees("Vi la salida."))
    const saved = session.store.messages<{
      id: string
      role: string
      parts: { type: string; text?: string }[]
    }>(session.threadId)
    const question = saved.find((message) => message.role === "user")
    expect(
      question?.parts.some((part) => part.text?.includes("<terminal"))
    ).toBe(true)
    app.unmount()
  }, 30_000)

  it("/clear empieza de cero: pantalla limpia y conversación nueva", async () => {
    const { app } = mount([{ text: "Primera respuesta." }])
    await until(sees("Pregunta o pide algo"))
    await type(app, "hola")
    app.stdin.write("\r")
    await until(sees("Primera respuesta."))
    await type(app, "/clear")
    // Esc cierra las sugerencias y Enter manda el comando tal cual.
    app.stdin.write("\u001B")
    await tick()
    app.stdin.write("\r")
    await until(sees("Contexto limpio"))
    expect(last()).not.toContain("Primera respuesta.")
    expect(last()).toContain("Pregunta o pide algo")
    app.unmount()
  })

  it("ctrl+t abre los modelos y ctrl+l limpia (sin prefijo)", async () => {
    const { app } = mount([{ text: "Hola." }])
    await until(sees("Pregunta o pide algo"))
    await tick()
    app.stdin.write("\u0014")
    await until(sees("Modelos"))
    app.stdin.write("\u001B")
    await until(() => !last().includes("esc cerrar"))
    await type(app, "hola")
    app.stdin.write("\r")
    await until(sees("Hola."))
    app.stdin.write("\u000C")
    await until(sees("Contexto limpio"))
    expect(last()).not.toContain("Hola.")
    app.unmount()
  })

  it("@ sugiere carpetas, archivos y agentes", async () => {
    const { app, folder } = mount([{ text: "ok" }])
    mkdirSync(path.join(folder, "src"), { recursive: true })
    writeFileSync(path.join(folder, "src", "lugar.ts"), "export {}\n")
    await until(sees("Pregunta o pide algo"))
    await type(app, "@expl")
    await until(sees("@explorar"))
    for (let index = 0; index < 4; index++) app.stdin.write("\u007F")
    await tick()
    await type(app, "luga")
    await until(sees("@src/lugar.ts"))
    app.unmount()
  })
})
