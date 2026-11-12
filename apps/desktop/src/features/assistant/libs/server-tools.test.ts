import { describe, expect, it } from "vitest"
import { ALWAYS_ASK } from "./desktop-approval"
import { desktopTools } from "./server-tools"

/* Modo Auto: las acciones del computador dejan de preguntar, salvo ALWAYS_ASK. */

async function asks(auto: boolean, name: string, input: object) {
  const tool = desktopTools({ autoApprove: auto })[name]
  const needs = tool?.needsApproval
  return typeof needs === "function"
    ? await needs(input as never, { toolCallId: "c1", messages: [] } as never)
    : Boolean(needs)
}

describe("desktopTools en modo Auto", () => {
  it("apagar, vaciar la papelera, cerrar ventanas y pagar preguntan igual", async () => {
    expect(await asks(true, "pc_power", { action: "shutdown" })).toBe(true)
    expect(await asks(true, "pc_empty_recycle_bin", {})).toBe(true)
    expect(await asks(true, "pc_close_window", {})).toBe(true)
    expect(await asks(true, "browser_click", { ref: 1, confirm: true })).toBe(
      true
    )
    expect(await asks(true, "browser_connect", { browser: "chrome" })).toBe(
      true
    )
  })

  it("lo demás deja de preguntar en Auto y pregunta en manual", async () => {
    expect(await asks(true, "pc_look", {})).toBe(false)
    expect(await asks(false, "pc_look", {})).toBe(true)
    expect(await asks(true, "browser_click", { ref: 1 })).toBe(false)
  })

  it("cada nombre de ALWAYS_ASK existe como herramienta", () => {
    const tools = desktopTools({ autoApprove: true })
    for (const name of ALWAYS_ASK) expect(tools[name]).toBeDefined()
  })
})
