// Copiado de may-o/src/features/battle-ai/libs/series.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import type { SeriesPoint } from "../types"
import {
  START_POINT,
  addPoint,
  closeSeries,
  downsample,
  liveCost,
  pointAt
} from "./series"

function point(t: number, tokens: number): SeriesPoint {
  return { t, tokens, cost: null, estimated: true }
}

describe("addPoint", () => {
  it("adds a point only when the tokens change", () => {
    const points = [START_POINT]
    expect(addPoint(points, point(250, 0))).toBe(points)
    expect(addPoint(points, point(250, 40))).toHaveLength(2)
  })
})

describe("liveCost", () => {
  it("prices input and output tokens", () => {
    expect(liveCost({ input: 0.001, output: 0.002 }, 100, 50)).toBeCloseTo(0.2)
  })

  it("returns null without prices", () => {
    expect(liveCost(undefined, 100, 50)).toBeNull()
  })
})

describe("closeSeries", () => {
  it("rescales the estimate so the line ends on the exact tokens and cost", () => {
    const points = [START_POINT, point(250, 50), point(500, 100)]
    expect(closeSeries(points, 600, 200, 0.02)).toEqual([
      { t: 0, tokens: 0, cost: 0, estimated: false },
      { t: 250, tokens: 100, cost: 0.01, estimated: false },
      { t: 500, tokens: 200, cost: 0.02, estimated: false }
    ])
  })

  it("adds the final point when the estimate was zero", () => {
    expect(closeSeries([START_POINT], 900, 30, null)).toEqual([
      { t: 0, tokens: 0, cost: null, estimated: false },
      { t: 900, tokens: 30, cost: null, estimated: false }
    ])
  })

  it("keeps the same list once closed", () => {
    const closed = closeSeries([START_POINT], 900, 30, null)
    expect(closeSeries(closed, 1200, 30, null)).toBe(closed)
  })
})

describe("downsample", () => {
  it("keeps the first and last points", () => {
    const points = Array.from({ length: 200 }, (_, t) => point(t, t))
    const result = downsample(points, 10)
    expect(result).toHaveLength(10)
    expect(result[0]).toBe(points[0])
    expect(result.at(-1)).toBe(points.at(-1))
  })

  it("returns the same list when it already fits", () => {
    const points = [START_POINT]
    expect(downsample(points)).toBe(points)
  })
})

describe("pointAt", () => {
  it("follows the drawn line between two points", () => {
    const points = [START_POINT, point(250, 40), point(500, 90)]
    expect(pointAt(points, 375)?.tokens).toBe(65)
  })

  it("keeps the last point after the line ends", () => {
    const points = [START_POINT, point(250, 40)]
    expect(pointAt(points, 900)?.tokens).toBe(40)
  })
})
