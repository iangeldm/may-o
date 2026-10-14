import { describe, expect, it } from "vitest"
import type { AssistantHudState } from "@/features/desktop"
import { hudLine } from "./hud-copy"

const state = (patch: Partial<AssistantHudState>): AssistantHudState => ({
  phase: "armed",
  heard: "",
  answer: "",
  tools: [],
  timings: {},
  ...patch
})

describe("hudLine", () => {
  it("muestra lo que oye mientras escucha", () => {
    expect(hudLine(state({ phase: "listening" }))).toEqual({
      text: "Te escucho",
      tone: "muted"
    })
    expect(
      hudLine(state({ phase: "listening", heard: "abre Spotify" }))?.text
    ).toBe("abre Spotify")
  })

  it("lo que está haciendo va antes que «Pensando…»", () => {
    const tools = [
      { id: "1", label: "Abrir Spotify", state: "running" as const }
    ]
    expect(hudLine(state({ phase: "thinking", tools }))?.text).toBe(
      "Abrir Spotify"
    )
    expect(hudLine(state({ phase: "thinking" }))?.text).toBe("Pensando…")
  })

  it("al hablar y al terminar no muestra texto (se oye)", () => {
    const answer = "Listo. Abrí Spotify y puse tu lista de foco."
    expect(hudLine(state({ phase: "speaking", answer }))).toBeNull()
    expect(hudLine(state({ phase: "armed", answer }))).toBeNull()
  })

  it("los errores en rojo", () => {
    expect(hudLine(state({ phase: "error", error: "Sin micrófono" }))).toEqual({
      text: "Sin micrófono",
      tone: "error"
    })
  })
})
