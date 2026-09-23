import { describe, expect, it } from "vitest"
import type { LaneResult } from "../types"
import {
  estimateTokens,
  formatMs,
  formatSpeed,
  placements,
  tokensPerSecond,
  winners
} from "./metrics"

function result(
  modelId: string,
  values: { first: number; total: number; speed: number; cost: number },
  status: LaneResult["status"] = "done"
): LaneResult {
  return {
    modelId,
    status,
    firstTokenMs: values.first,
    totalMs: values.total,
    respondingMs: null,
    tokensPerSecond: values.speed,
    inputTokens: null,
    outputTokens: null,
    cost: values.cost
  }
}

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

describe("estimateTokens", () => {
  it("aproxima 4 caracteres por token", () => {
    expect(estimateTokens("a".repeat(40))).toBe(10)
  })
})

describe("winners", () => {
  const fast = result("a", { first: 200, total: 3000, speed: 90, cost: 0.02 })
  const cheap = result("b", { first: 900, total: 2000, speed: 40, cost: 0 })

  it("elige al mejor de cada métrica", () => {
    expect(winners([fast, cheap])).toEqual({
      firstTokenMs: "a",
      totalMs: "b",
      tokensPerSecond: "a",
      cost: "b"
    })
  })

  it("no premia un empate", () => {
    const free = result("c", { first: 900, total: 2000, speed: 40, cost: 0 })
    expect(winners([cheap, free]).cost).toBeUndefined()
  })

  it("ignora los que fallaron y no premia a uno solo", () => {
    const failed = result(
      "c",
      { first: 1, total: 1, speed: 999, cost: 0 },
      "error"
    )
    expect(winners([fast, failed])).toEqual({})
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

describe("placements", () => {
  it("ranks finished models by total time", () => {
    expect(
      placements([
        result("slow", { first: 1, total: 900, speed: 1, cost: 0 }),
        result("fast", { first: 1, total: 300, speed: 1, cost: 0 }),
        result("broken", { first: 1, total: 100, speed: 1, cost: 0 }, "error")
      ])
    ).toEqual({ fast: 1, slow: 2 })
  })
})
