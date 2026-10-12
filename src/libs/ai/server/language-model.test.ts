import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const { reasoningOptions, usesAdaptiveThinking } =
  await import("./language-model")

describe("razonamiento de Claude", () => {
  it("4.6 en adelante: adaptativo con effort; antes, presupuesto", () => {
    for (const model of [
      "claude-opus-5-5",
      "claude-sonnet-5-5",
      "claude-haiku-5-5",
      "claude-opus-4-8",
      "claude-sonnet-4-6",
      "claude-fable-5-1",
      "claude-opus-5"
    ]) {
      expect(usesAdaptiveThinking(model), model).toBe(true)
    }
    for (const model of [
      "claude-haiku-4-5",
      "claude-sonnet-4-5-20250929",
      "claude-opus-4-1",
      "claude-3-7-sonnet-latest"
    ]) {
      expect(usesAdaptiveThinking(model), model).toBe(false)
    }
  })

  it("no manda budgetTokens a los modelos que lo rechazan", () => {
    expect(reasoningOptions("anthropic", "high", "claude-opus-5-5")).toEqual({
      anthropic: {
        thinking: { type: "adaptive", display: "summarized" },
        effort: "high"
      }
    })
    expect(
      reasoningOptions("anthropic", "low", "claude-haiku-4-5")?.anthropic
    ).toMatchObject({ thinking: { type: "enabled" } })
  })
})
