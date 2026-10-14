// Copiado de may-o/src/libs/ai/speed.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { tokensPerSecond } from "./speed"

describe("tokensPerSecond", () => {
  it("cuenta desde el primer token", () => {
    expect(
      tokensPerSecond({
        firstTokenAt: 500,
        finishedAt: 2500,
        outputTokens: 100
      })
    ).toBe(50)
  })

  it("sin tokens no hay velocidad", () => {
    expect(
      tokensPerSecond({ firstTokenAt: null, finishedAt: 900, outputTokens: 0 })
    ).toBeNull()
  })
})
