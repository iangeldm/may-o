import { describe, expect, it } from "vitest"
import { type PulseTurn, buildPulse, percentile, savedSeconds } from "./pulse"

const turn = (patch: Partial<PulseTurn>): PulseTurn => ({
  created_at: "2026-10-06T09:15:00",
  source: "wake",
  outcome: "answered",
  phrase: "qué hora es",
  understand_ms: 400,
  think_ms: 600,
  voice_ms: 200,
  reflex_ms: 1200,
  tools: [],
  actions_ok: 0,
  actions_failed: 0,
  ...patch
})

describe("buildPulse", () => {
  const today = new Date("2026-10-06T20:00:00")
  const rows = [
    turn({}),
    turn({
      reflex_ms: 2000,
      tools: ["pc_open_app"],
      actions_ok: 1,
      phrase: "abre spotify"
    }),
    turn({ created_at: "2026-10-05T22:00:00", reflex_ms: 900 }),
    turn({ outcome: "no_speech", reflex_ms: null }),
    turn({ outcome: "cancelled", source: "hotkey", reflex_ms: null })
  ]
  const pulse = buildPulse(rows, today)

  it("mide el reflejo solo con turnos respondidos", () => {
    expect(pulse.answered).toBe(3)
    expect(pulse.reflex.p50).toBe(1200)
    expect(pulse.reflex.p90).toBe(2000)
  })

  it("cuenta autonomía, oído fino y racha", () => {
    expect(pulse.autonomy).toBeCloseTo(1 / 3)
    expect(pulse.falseWakes).toBe(1)
    expect(pulse.cancelled).toBe(1)
    expect(pulse.streakDays).toBe(2)
    expect(pulse.topTools).toEqual([{ name: "pc_open_app", count: 1 }])
  })

  it("arma el mapa de calor por día y hora (lunes = 0)", () => {
    // 2026-10-06 es martes.
    expect(pulse.heat[1][9]).toBe(4)
    expect(pulse.heat[0][22]).toBe(1)
  })
})

describe("savedSeconds", () => {
  it("suma por herramienta o cuenta la respuesta", () => {
    expect(savedSeconds({ outcome: "answered", tools: [] })).toBe(30)
    expect(
      savedSeconds({
        outcome: "answered",
        tools: ["pc_open_app", "gmail__search"]
      })
    ).toBe(68)
    expect(savedSeconds({ outcome: "no_speech", tools: [] })).toBe(0)
  })
})

describe("percentile", () => {
  it("devuelve null sin datos", () => {
    expect(percentile([], 0.5)).toBeNull()
    expect(percentile([3, 1, 2], 0.5)).toBe(2)
  })
})
