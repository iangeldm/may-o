import type { UIMessage } from "ai"
import { describe, expect, it } from "vitest"
import {
  ALWAYS_ASK,
  alwaysAsks,
  approvedPart,
  awaitsDesktopRun,
  desktopCallStep,
  desktopCallsToRun
} from "./desktop-approval"
import { DESKTOP_TOOLS } from "./desktop-tools"

type Part = UIMessage["parts"][number]

function call(
  name: string,
  state: string,
  extra: Record<string, unknown> = {}
): Part {
  return {
    type: `tool-${name}`,
    toolCallId: `id-${name}-${state}`,
    state,
    input: {},
    ...extra
  } as unknown as Part
}

const requested = (name: string, input: object = {}) =>
  call(name, "approval-requested", { input, approval: { id: `a-${name}` } })
const responded = (name: string, approved: boolean) =>
  call(name, "approval-responded", {
    approval: { id: `a-${name}`, approved }
  })

describe("desktopCallStep", () => {
  it("lo que llegó sin pedir permiso corre (Auto o herramientas sin permiso)", () => {
    expect(desktopCallStep(call("pc_open_app", "input-available"))).toBe("run")
    expect(desktopCallStep(call("pc_look", "input-available"))).toBe("run")
  })

  it("lo que pide permiso espera al «sí» y no corre antes", () => {
    expect(desktopCallStep(requested("pc_power"))).toBe("wait")
    expect(desktopCallStep(responded("pc_power", true))).toBe("run")
    expect(desktopCallStep(responded("pc_power", false))).toBe("skip")
  })

  it("lo que siempre pregunta y llegó sin petición de permiso no corre", () => {
    expect(desktopCallStep(call("pc_power", "input-available"))).toBe("refuse")
    expect(
      desktopCallStep(
        call("browser_click", "input-available", {
          input: { ref: 3, confirm: true }
        })
      )
    ).toBe("refuse")
    // Un clic normal (sin confirm) no pide permiso.
    expect(
      desktopCallStep(
        call("browser_click", "input-available", { input: { ref: 3 } })
      )
    ).toBe("run")
  })

  it("ignora lo que ya tiene resultado y lo que no es del computador", () => {
    expect(desktopCallStep(call("pc_power", "output-available"))).toBe("skip")
    expect(desktopCallStep(call("fs_write", "input-available"))).toBe("skip")
    expect(desktopCallStep({ type: "text", text: "hola" } as Part)).toBe("skip")
  })
})

describe("desktopCallsToRun", () => {
  it("no repite una llamada ya empezada", () => {
    const parts = [
      call("pc_open_app", "input-available"),
      requested("pc_power"),
      call("pc_media", "input-available")
    ]
    const started = new Set(["id-pc_open_app-input-available"])
    expect(
      desktopCallsToRun(parts, started).map((item) => item.toolName)
    ).toEqual(["pc_media"])
  })

  it("con el «sí» puesto, la parte aprobada corre", () => {
    const [ready] = desktopCallsToRun(
      [approvedPart(requested("pc_power"))],
      new Set()
    )
    expect(ready).toMatchObject({ toolName: "pc_power", step: "run" })
  })
})

describe("awaitsDesktopRun", () => {
  const message = (parts: Part[]): UIMessage[] => [
    { id: "1", role: "assistant", parts }
  ]

  it("no reenvía un «sí» a una acción del PC sin su resultado", () => {
    expect(awaitsDesktopRun(message([responded("pc_power", true)]))).toBe(true)
  })

  it("un «no» o una herramienta del servidor sí se reenvían", () => {
    expect(awaitsDesktopRun(message([responded("pc_power", false)]))).toBe(
      false
    )
    expect(awaitsDesktopRun(message([responded("fs_write", true)]))).toBe(false)
  })
})

describe("ALWAYS_ASK", () => {
  it("solo contiene herramientas que piden permiso en su tabla", () => {
    for (const name of ALWAYS_ASK) {
      expect(DESKTOP_TOOLS[name].approval).not.toBe(false)
    }
  })

  it("browser_connect pregunta solo para Chrome", () => {
    expect(alwaysAsks("browser_connect", { browser: "chrome" })).toBe(true)
    expect(alwaysAsks("browser_connect", { browser: "mayo" })).toBe(false)
    expect(alwaysAsks("pc_look", {})).toBe(false)
  })
})
