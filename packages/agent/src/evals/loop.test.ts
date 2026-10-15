import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { AgentHost } from "../host"
import type { AgentEvent } from "../protocol"
import { runAgent } from "../session/loop"
import { closeStores, openStore } from "../session/store"
import { listLocalSkills, skillsIndexPrompt } from "../skills/local-skills"
import { type ScriptStep, scriptedModel } from "./scripted-model"

/*
 * El bucle del agente de punta a punta con un modelo guionado: las
 * herramientas corren de verdad en una carpeta temporal.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-loop-"))
afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

let counter = 0
function setup(script: ScriptStep[], overrides: Partial<AgentHost> = {}) {
  counter += 1
  const workspace = path.join(root, `w${counter}`)
  const dataDir = path.join(root, `d${counter}`)
  mkdirSync(workspace, { recursive: true })
  const model = scriptedModel(script)
  const events: AgentEvent[] = []
  const host: AgentHost = {
    surface: "work",
    platform: "windows",
    workspace,
    dataDir,
    globalInstructions: null,
    interactive: true,
    model,
    modelId: "anthropic:claude-test",
    auxModel: () => model,
    extraTools: {},
    hiddenTools: [],
    extraPrompt: { stable: [], volatile: [] },
    rules: [],
    smartReview: false,
    emit: (event) => events.push(event),
    ...overrides
  }
  const store = openStore(dataDir)
  const now = new Date().toISOString()
  store.insertThread({
    id: "t",
    projectId: null,
    title: "prueba",
    permissionMode: "manual",
    pinned: false,
    profile: "codigo",
    createdAt: now,
    updatedAt: now
  })
  return { host, model, events, workspace, store }
}

async function run(
  host: AgentHost,
  prompt: string,
  extra: Partial<Parameters<typeof runAgent>[0]> = {}
) {
  const { result } = await runAgent({
    host,
    threadId: "t",
    turnId: "turno-1",
    profile: "codigo",
    mode: "manual",
    allowed: new Set(),
    messages: [{ role: "user", content: prompt }],
    ...extra
  })
  const steps = await result.steps
  return { steps, text: await result.text }
}

describe("bucle del agente", () => {
  it("sigue una skill: índice → load_skill → read_skill_file", async () => {
    const { host, model } = setup([
      { tools: [{ name: "load_skill", input: { name: "ordenar-carpetas" } }] },
      {
        tools: [
          {
            name: "read_skill_file",
            input: {
              skill: "ordenar-carpetas",
              path: "references/tipos-de-archivo.md"
            }
          }
        ]
      },
      { text: "Plan listo." }
    ])
    host.extraPrompt.volatile = [
      skillsIndexPrompt(listLocalSkills(host.dataDir, null))
    ]
    const { steps } = await run(host, "ordena mis descargas")
    expect(JSON.stringify(model.calls[0].prompt)).toContain("ordenar-carpetas")
    const loaded = steps[0].toolResults[0].output as { archivos: string[] }
    expect(loaded.archivos).toContain("references/tipos-de-archivo.md")
    const file = steps[1].toolResults[0].output as { content: string }
    expect(file.content).toContain("Extensión → carpeta")
  })

  it("lee, edita (tolerante) y verifica dentro de la carpeta sin preguntar", async () => {
    const { host, workspace, store } = setup([
      {
        tools: [
          {
            name: "fs_write",
            input: {
              path: "app.ts",
              content: "function a() {\n  return 1\n}\n"
            }
          }
        ]
      },
      { tools: [{ name: "fs_read", input: { path: "app.ts" } }] },
      {
        tools: [
          {
            name: "fs_edit",
            // Otra sangría: el replacer la encuentra igual.
            input: {
              path: "app.ts",
              oldText: "function a() {\nreturn 1\n}",
              newText: "function a() {\n  return 2\n}"
            }
          }
        ]
      },
      { text: "Listo: a() devuelve 2." }
    ])
    const { steps, text } = await run(host, "cambia a() para que devuelva 2")
    expect(text).toBe("Listo: a() devuelve 2.")
    expect(readFileSync(path.join(workspace, "app.ts"), "utf8")).toContain(
      "return 2"
    )
    const edit = steps[2].toolResults[0]
    expect((edit.output as { diff: string }).diff).toContain("+  return 2")
    expect(store.events({ threadId: "t" }).map((event) => event.kind)).toEqual([
      "file.edit",
      "file.create"
    ])
  })

  it("no deja editar un archivo sin leerlo antes", async () => {
    const { host, workspace } = setup([
      {
        tools: [
          {
            name: "fs_edit",
            input: { path: "nota.md", oldText: "hola", newText: "chao" }
          }
        ]
      },
      { text: "fin" }
    ])
    writeFileSync(path.join(workspace, "nota.md"), "hola")
    const { steps } = await run(host, "edita")
    const result = steps[0].content.find((part) => part.type === "tool-error")
    expect(String((result as { error: unknown }).error)).toMatch(
      /Lee «nota.md»/
    )
    expect(readFileSync(path.join(workspace, "nota.md"), "utf8")).toBe("hola")
  })

  it("niega la lista hardline aunque esté en Auto", async () => {
    const { host } = setup([
      {
        tools: [
          { name: "sh_run", input: { command: "Format-Volume -DriveLetter D" } }
        ]
      },
      { text: "no pude" }
    ])
    const { steps } = await run(host, "formatea D", { mode: "auto" })
    const error = steps[0].content.find((part) => part.type === "tool-error")
    expect(String((error as { error: unknown }).error)).toMatch(
      /Nunca hago esto/
    )
  })

  it("sin persona presente, lo que pediría permiso se niega y sigue", async () => {
    const { host, workspace } = setup(
      [
        { tools: [{ name: "fs_delete", input: { path: "x.txt" } }] },
        { text: "No pude borrarlo sin permiso." }
      ],
      { interactive: false, surface: "headless" }
    )
    writeFileSync(path.join(workspace, "x.txt"), "x")
    const { steps, text } = await run(host, "borra x.txt")
    const error = steps[0].content.find((part) => part.type === "tool-error")
    expect(String((error as { error: unknown }).error)).toMatch(/no hay nadie/i)
    expect(readFileSync(path.join(workspace, "x.txt"), "utf8")).toBe("x")
    expect(text).toMatch(/sin permiso/)
  })

  it("pregunta antes de borrar cuando hay persona (la respuesta se pausa)", async () => {
    const { host, workspace } = setup([
      { tools: [{ name: "fs_delete", input: { path: "y.txt" } }] },
      { text: "no debería llegar aquí" }
    ])
    writeFileSync(path.join(workspace, "y.txt"), "y")
    const { steps } = await run(host, "borra y.txt")
    expect(steps).toHaveLength(1)
    expect(
      steps[0].content.some((part) => part.type === "tool-approval-request")
    ).toBe(true)
  })

  it("lleva la lista de tareas y avisa a la cara", async () => {
    const { host, events, store } = setup([
      {
        tools: [
          {
            name: "todo",
            input: {
              items: [
                { text: "Leer", status: "done" },
                { text: "Editar", status: "in_progress" },
                { text: "Probar", status: "pending" }
              ]
            }
          }
        ]
      },
      { text: "ok" }
    ])
    await run(host, "haz varias cosas")
    expect(store.todos("t")).toHaveLength(3)
    expect(events.some((event) => event.type === "todo.updated")).toBe(true)
  })

  it("entrega lo que la persona escribió mientras trabajaba", async () => {
    const { host, model, store, events } = setup([
      { tools: [{ name: "fs_list", input: { path: "." } }] },
      { text: "Entendido, en la otra carpeta." }
    ])
    store.pushSteer("t", "no, en la otra carpeta")
    await run(host, "lista la carpeta")
    const prompt = JSON.stringify(model.calls[0].prompt)
    expect(prompt).toContain("no, en la otra carpeta")
    expect(events.some((event) => event.type === "steer.delivered")).toBe(true)
  })

  it("una llamada a una herramienta que no existe vuelve como error corregible", async () => {
    const { host } = setup([
      { tools: [{ name: "FS_LIST", input: { path: "." } }] },
      { tools: [{ name: "no_existe", input: {} }] },
      { text: "fin" }
    ])
    const { steps } = await run(host, "lista")
    expect(steps[0].toolCalls[0].toolName).toBe("fs_list")
    expect(steps[1].toolCalls[0].toolName).toBe("invalid")
  })

  it("el modo plan no ve herramientas que cambian cosas", async () => {
    const { host, model } = setup([{ text: "Este es el plan…" }])
    await run(host, "arregla todo", { profile: "plan" })
    const tools = (model.calls[0].tools ?? []).map((item) => item.name)
    expect(tools).toContain("fs_read")
    expect(tools).toContain("plan_exit")
    expect(tools).not.toContain("fs_write")
    expect(tools).not.toContain("sh_run")
  })

  it("en modo Plan, presentar el plan pausa la respuesta hasta que la persona elige", async () => {
    const { host, model } = setup([
      {
        tools: [
          {
            name: "plan_exit",
            input: { plan: "1. Leer suma.js\n2. Agregar pruebas" }
          }
        ]
      },
      { text: "no debería llegar aquí" }
    ])
    const { steps } = await run(host, "agrega pruebas", { profile: "plan" })
    expect(steps).toHaveLength(1)
    expect(steps[0].toolCalls[0].toolName).toBe("plan_exit")
    expect(steps[0].toolResults).toHaveLength(0)
    expect(model.calls).toHaveLength(1)
  })

  it("fuera del modo Plan, plan_exit no está activa", async () => {
    const { host, model } = setup([{ text: "hola" }])
    await run(host, "hola")
    const tools = (model.calls[0].tools ?? []).map((item) => item.name)
    expect(tools).not.toContain("plan_exit")
    expect(tools).toContain("fs_write")
  })

  it("en el último paso apaga las herramientas y pide cerrar", async () => {
    const loop = Array.from({ length: 14 }, (_, index) => ({
      // Cada llamada distinta: sin ciclos, para llegar al tope de pasos.
      tools: [{ name: "fs_mkdir", input: { path: `carpeta-${index}` } }]
    }))
    const { host, model } = setup([...loop, { text: "Resumen final." }], {
      surface: "voice"
    })
    const { text } = await run(host, "trabaja mucho")
    const last = model.calls.at(-1)
    expect(last?.tools ?? []).toHaveLength(0)
    expect(JSON.stringify(last?.prompt)).toContain("último paso")
    expect(text).toBe("Resumen final.")
  })

  it("reintenta un error pasajero del proveedor y avisa", async () => {
    const { host, events } = setup([
      {
        error: Object.assign(new Error("Overloaded"), {
          responseHeaders: { "retry-after-ms": "10" }
        })
      },
      { text: "ya" }
    ])
    const { text } = await run(host, "hola")
    expect(text).toBe("ya")
    expect(
      events.some(
        (event) => event.type === "session.status" && event.status === "retry"
      )
    ).toBe(true)
  })
})

describe("agentes propios", () => {
  it("task corre un agente de .mayo/agents con su modelo, prompt y herramientas", async () => {
    const child = scriptedModel([
      { tools: [{ name: "fs_list", input: { path: "." } }] },
      { text: "Informe: todo en orden." }
    ])
    const { host, workspace, events } = setup(
      [
        {
          tools: [
            {
              name: "task",
              input: {
                agent: "revisor",
                description: "revisar la carpeta",
                prompt: "Revisa lo que hay en la carpeta de trabajo."
              }
            }
          ]
        },
        { text: "El revisor dice que todo está en orden." }
      ],
      {
        resolveModel: async (id) =>
          id === "guion:hijo" ? { model: child, id } : null
      }
    )
    mkdirSync(path.join(workspace, ".mayo", "agents"), { recursive: true })
    writeFileSync(
      path.join(workspace, ".mayo", "agents", "revisor.md"),
      "---\ndescription: Revisa carpetas\nmodel: guion:hijo\ntools: [fs_list, fs_read]\n---\nEres un revisor minucioso."
    )
    const { text } = await run(host, "revisa la carpeta")
    expect(text).toContain("todo está en orden")
    const system = JSON.stringify(child.calls[0]?.prompt)
    expect(system).toContain("Eres un revisor minucioso.")
    expect(child.calls[0]?.tools?.map((tool) => tool.name).sort()).toEqual([
      "fs_list",
      "fs_read",
      "invalid"
    ])
    expect(events).toContainEqual({
      type: "subagent.finished",
      profile: "revisor",
      summary: "Informe: todo en orden."
    })
  })
})
