import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { closeStores } from "@may-o/agent"
import { type ScriptStep, scriptedModel } from "@may-o/agent/testing"
import type { ResolvedModel } from "./models"
import { openSession, threadsIn } from "./session"
import { answerApproval, answerPlan, answerTool, runTurn } from "./turn"

/*
 * El turno de la terminal de punta a punta con el modelo guionado: el motor
 * corre de verdad sobre una carpeta temporal y un SQLite temporal.
 */

const root = mkdtempSync(path.join(os.tmpdir(), "mayo-cli-"))
beforeAll(() => {
  process.env.MAYO_HOME = path.join(root, "home")
})
afterAll(() => {
  closeStores()
  rmSync(root, { recursive: true, force: true })
})

// Un comando que pide permiso (corre código) y deja huella; igual en PowerShell y bash.
const write = (file: string) =>
  `node -e "require('fs').writeFileSync('${file}','hola')"`

let counter = 0
function setup(
  script: ScriptStep[],
  mode: "manual" | "auto" | "plan" = "manual"
) {
  counter += 1
  const folder = path.join(root, `w${counter}`)
  mkdirSync(folder, { recursive: true })
  const session = openSession({ folder, mode })
  const resolved: ResolvedModel = {
    model: scriptedModel(script),
    id: "anthropic:claude-test",
    source: "anthropic",
    modelId: "claude-test",
    direct: true
  }
  const turn = (text?: string, interactive = true) =>
    runTurn({ session, resolved, config: {}, text, interactive })
  return { session, folder, turn }
}

function textOf(message: { parts: { type: string; text?: string }[] } | null) {
  return (message?.parts ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("")
}

describe("turno de la terminal", () => {
  it("responde, guarda y nombra la conversación", async () => {
    const { session, turn, folder } = setup([{ text: "Hola, aquí estoy." }])
    const outcome = await turn("hola mayo")
    expect(outcome.error).toBeNull()
    expect(textOf(outcome.message)).toBe("Hola, aquí estoy.")
    const saved = session.store.messages(session.threadId)
    expect(saved.map((item) => item.role)).toEqual(["user", "assistant"])
    expect(session.store.thread(session.threadId)?.title).toBe("hola mayo")
    // `mayo -c` la encuentra en la misma carpeta.
    expect(threadsIn(session.store, folder)[0].id).toBe(session.threadId)
    expect(
      openSession({ folder, mode: "manual", resume: "last" }).threadId
    ).toBe(session.threadId)
  })

  it("pide permiso para un comando y sigue al aprobar", async () => {
    const { session, turn, folder } = setup([
      { tools: [{ name: "sh_run", input: { command: write("nota.txt") } }] },
      { text: "Listo, la escribí." }
    ])
    const first = await turn("escribe nota.txt")
    expect(first.approvals).toHaveLength(1)
    expect(first.approvals[0].tool).toBe("sh_run")
    expect(existsSync(path.join(folder, "nota.txt"))).toBe(false)

    answerApproval(session, first.approvals[0].approvalId, true)
    const second = await turn()
    expect(second.error).toBeNull()
    expect(second.approvals).toEqual([])
    expect(readFileSync(path.join(folder, "nota.txt"), "utf8")).toBe("hola")
    expect(textOf(second.message)).toContain("Listo, la escribí.")
    // Sigue siendo la misma respuesta (no una nueva).
    expect(second.message?.id).toBe(first.message?.id)
  })

  it("al negar no corre nada", async () => {
    const { session, turn, folder } = setup([
      { tools: [{ name: "sh_run", input: { command: write("no.txt") } }] },
      { text: "Entendido, no la escribo." }
    ])
    const first = await turn("escribe no.txt")
    answerApproval(session, first.approvals[0].approvalId, false, "no")
    const second = await turn()
    expect(existsSync(path.join(folder, "no.txt"))).toBe(false)
    expect(textOf(second.message)).toContain("no la escribo")
  })

  it("sin persona (mayo -p) lo que pide permiso se niega solo", async () => {
    const { turn, folder } = setup([
      { tools: [{ name: "sh_run", input: { command: write("x.txt") } }] },
      { text: "No pude escribir." }
    ])
    const outcome = await turn("escribe x.txt", false)
    expect(outcome.approvals).toEqual([])
    expect(existsSync(path.join(folder, "x.txt"))).toBe(false)
    expect(textOf(outcome.message)).toContain("No pude escribir.")
  })

  it("clarify: la cara responde y el turno sigue", async () => {
    const { session, turn } = setup([
      {
        tools: [
          {
            name: "clarify",
            input: {
              questions: [
                {
                  question: "¿Dónde lo guardo?",
                  options: [{ label: "Aquí" }, { label: "En docs" }]
                }
              ]
            }
          }
        ]
      },
      { text: "Lo guardo en docs." }
    ])
    const first = await turn("guarda el resumen")
    expect(first.questions).toHaveLength(1)
    expect(first.questions[0].tool).toBe("clarify")
    answerTool(session, first.questions[0].toolCallId, {
      answers: { "¿Dónde lo guardo?": "En docs" }
    })
    const second = await turn()
    expect(second.questions).toEqual([])
    expect(textOf(second.message)).toContain("Lo guardo en docs.")
  })

  it("Plan: elegir «Automático» cambia el modo de la conversación", async () => {
    const { session, turn } = setup(
      [
        {
          tools: [
            {
              name: "plan_exit",
              input: { plan: "1. Crear nota.txt con el saludo.\n2. Verificar." }
            }
          ]
        },
        { text: "Ejecuto el plan." }
      ],
      "plan"
    )
    const first = await turn("planea una nota")
    expect(first.questions[0]?.tool).toBe("plan_exit")
    const mode = answerPlan(session, first.questions[0].toolCallId, {
      choice: "auto"
    })
    expect(mode).toBe("auto")
    expect(session.store.thread(session.threadId)?.permissionMode).toBe("auto")
    const second = await turn()
    expect(textOf(second.message)).toContain("Ejecuto el plan.")
  })

  it("un comando de .mayo/commands llega expandido; se guarda como se escribió", async () => {
    const { session, folder } = setup([])
    const model = scriptedModel([{ text: "Hola, Ana." }])
    mkdirSync(path.join(folder, ".mayo", "commands"), { recursive: true })
    writeFileSync(
      path.join(folder, ".mayo", "commands", "saluda.md"),
      "---\ndescription: Saluda\n---\nSaluda a $ARGUMENTS en verso."
    )
    const outcome = await runTurn({
      session,
      resolved: {
        model,
        id: "anthropic:claude-test",
        source: "anthropic",
        modelId: "claude-test",
        direct: true
      },
      config: {},
      text: "/saluda Ana",
      interactive: true
    })
    expect(outcome.error).toBeNull()
    const sent = JSON.stringify(model.calls[0]?.prompt)
    expect(sent).toContain("Saluda a Ana en verso.")
    expect(sent).not.toContain("/saluda")
    const [question] = session.store.messages(session.threadId)
    expect(textOf(question as never)).toBe("/saluda Ana")
  })

  it("un error del modelo vuelve como texto para la persona", async () => {
    const { turn } = setup([{ error: new Error("401 invalid x-api-key") }])
    const outcome = await turn("hola")
    expect(outcome.error).toMatch(/clave/)
  })
})
