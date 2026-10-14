// Copiado de may-o/src/features/battle-ai/libs/chart.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import type { LaneResult } from "../types"
import type { HoverItem } from "./chart"
import { endLabels, niceMax, speedAt, stateAt } from "./chart"

function item(overrides: Partial<HoverItem>): HoverItem {
  return {
    id: "m",
    name: "Modelo",
    color: "red",
    points: [
      { t: 0, tokens: 0, cost: 0, estimated: false },
      { t: 2000, tokens: 100, cost: 0, estimated: false }
    ],
    point: { t: 1000, tokens: 50, cost: 0, estimated: true },
    t: 1000,
    ...overrides
  }
}

describe("niceMax", () => {
  it("redondea hacia arriba a un tope cómodo", () => {
    expect(niceMax(3240)).toBe(5000)
    expect(niceMax(90)).toBe(100)
    expect(niceMax(10)).toBe(10)
  })
})

describe("stateAt", () => {
  it("antes de su primer token espera", () => {
    expect(
      stateAt(
        item({
          result: { status: "writing", firstTokenMs: 1500 } as LaneResult
        })
      )
    ).toBe("esperando")
  })

  it("escribiendo si ya tiene tokens", () => {
    expect(
      stateAt(
        item({ result: { status: "writing", firstTokenMs: 200 } as LaneResult })
      )
    ).toBe("escribiendo")
  })

  it("terminó si pasó su último punto", () => {
    expect(
      stateAt(
        item({
          t: 3000,
          result: { status: "done", firstTokenMs: 200 } as LaneResult
        })
      )
    ).toBe("terminó")
  })
})

describe("speedAt", () => {
  it("sin primer token no hay velocidad", () => {
    expect(speedAt(item({}))).toBe("— tok/s")
  })
})

describe("endLabels", () => {
  it("separa los nombres que quedarían encimados", () => {
    const labels = endLabels(
      [
        item({
          id: "a",
          points: [{ t: 10, tokens: 5, cost: 0, estimated: false }]
        }),
        item({
          id: "b",
          points: [{ t: 10, tokens: 5, cost: 0, estimated: false }]
        })
      ],
      (t) => t,
      (tokens) => tokens
    )
    expect(labels[1].y - labels[0].y).toBeGreaterThanOrEqual(14)
  })

  it("no pone nombre a las líneas en cero", () => {
    const labels = endLabels(
      [item({ points: [{ t: 10, tokens: 0, cost: 0, estimated: false }] })],
      (t) => t,
      (tokens) => tokens
    )
    expect(labels).toEqual([])
  })
})
