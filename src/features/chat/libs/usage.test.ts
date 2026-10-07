// Copiado de may-o/src/features/chat/libs/usage.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import type { ChatMessage } from "../types"
import { summarizeUsage } from "./usage"

function answer(totalTokens: number, cost: number | null): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    parts: [],
    metadata: {
      usage: {
        inputTokens: totalTokens - 10,
        outputTokens: 10,
        totalTokens
      } as NonNullable<ChatMessage["metadata"]>["usage"],
      cost
    }
  }
}

describe("summarizeUsage", () => {
  it("el contexto es la última respuesta; el costo, la suma", () => {
    const usage = summarizeUsage([answer(100, 0.01), answer(300, 0.02)], 1000)
    expect(usage.used).toBe(300)
    expect(usage.percent).toBeCloseTo(0.3)
    expect(usage.totalTokens).toBe(400)
    expect(usage.cost).toBeCloseTo(0.03)
    expect(usage.hasUnknownCost).toBe(false)
  })

  it("avisa si algún modelo no informó su precio", () => {
    expect(summarizeUsage([answer(50, null)], 1000).hasUnknownCost).toBe(true)
  })

  it("sin respuestas todo es cero", () => {
    const usage = summarizeUsage([], 0)
    expect(usage.used).toBe(0)
    expect(usage.percent).toBe(0)
  })
})
