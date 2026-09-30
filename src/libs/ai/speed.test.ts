import { describe, expect, it } from "vitest"
import { formatMs, formatSpeed, tokensPerSecond } from "./speed"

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

describe("formatos", () => {
  it("muestra milisegundos y segundos", () => {
    expect(formatMs(850)).toBe("850 ms")
    expect(formatMs(2400)).toBe("2.4 s")
    expect(formatMs(null)).toBe("—")
  })

  it("muestra la velocidad", () => {
    expect(formatSpeed(42.37)).toBe("42.4 tok/s")
  })
})
