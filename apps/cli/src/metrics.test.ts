import { describe, expect, it } from "vitest"
import {
  EMPTY_METRICS,
  addTurn,
  compact,
  contextText,
  dollars,
  metricParts,
  tokensPerSecond
} from "./metrics"

describe("metrics", () => {
  it("suma los turnos y toma el contexto del último paso", () => {
    const one = addTurn(EMPTY_METRICS, {
      usage: { inputTokens: 3000, outputTokens: 200 },
      lastStep: { inputTokens: 1200 },
      cost: 0.01,
      firstTokenAt: 1000,
      finishedAt: 5000
    })
    expect(one).toMatchObject({
      input: 3000,
      output: 200,
      cost: 0.01,
      context: 1200,
      speed: 50
    })
    const two = addTurn(one, {
      usage: { inputTokens: 500, outputTokens: 100 },
      cost: 0.02,
      firstTokenAt: 0,
      finishedAt: 1000
    })
    expect(two.input).toBe(3500)
    expect(two.output).toBe(300)
    expect(two.cost).toBeCloseTo(0.03)
    expect(two.speed).toBe(100)
  })

  it("calcula el costo con el precio por millón si el proveedor no lo da", () => {
    const next = addTurn(EMPTY_METRICS, {
      usage: { inputTokens: 1_000_000, outputTokens: 500_000 },
      pricing: { input: 3, output: 15 }
    })
    expect(next.cost).toBeCloseTo(10.5)
  })

  it("sin precio no inventa dólares y sin medida no inventa velocidad", () => {
    const next = addTurn(EMPTY_METRICS, {
      usage: { inputTokens: 10, outputTokens: 5 }
    })
    expect(next.cost).toBeNull()
    expect(next.speed).toBeNull()
    expect(tokensPerSecond(5, 1000, 1050)).toBeNull()
    expect(tokensPerSecond(0, 1000, 5000)).toBeNull()
  })

  it("sin uso (modelo remoto) deja las métricas como están", () => {
    expect(addTurn(EMPTY_METRICS, { usage: null })).toBe(EMPTY_METRICS)
  })

  it("da formato corto", () => {
    expect(compact(950)).toBe("950")
    expect(compact(12_345)).toBe("12,3k")
    expect(compact(200_000)).toBe("200k")
    expect(dollars(0.0034)).toBe("$0,0034")
    expect(dollars(0.034)).toBe("$0,034")
    expect(dollars(1.2)).toBe("$1,20")
    expect(contextText(12_000, 200_000)).toBe("ctx 12k/200k (6%)")
    expect(contextText(12_000, 0)).toBe("ctx 12k")
    expect(contextText(0, 200_000)).toBeNull()
  })

  it("la línea compacta solo muestra lo que se sabe", () => {
    expect(metricParts(EMPTY_METRICS, 100)).toEqual([])
    expect(
      metricParts(
        { input: 1500, output: 300, cost: 0.5, context: 1000, speed: 41.6 },
        10_000
      )
    ).toEqual(["↑1,5k ↓300", "ctx 1k/10k (10%)", "$0,500", "42 tok/s"])
  })
})
