// Copiado de may-o/src/libs/format.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import {
  formatBytes,
  formatCost,
  formatMs,
  formatRelativeDate,
  formatShortDate,
  formatSpeed,
  formatTokens,
  plural
} from "./format"

describe("formatTokens", () => {
  it("deja las cifras pequeñas tal cual", () => {
    expect(formatTokens(950)).toBe("950")
  })

  it("usa un decimal por debajo de 10k y redondea desde 10k", () => {
    expect(formatTokens(1000)).toBe("1k")
    expect(formatTokens(1250)).toBe("1.3k")
    expect(formatTokens(12_400)).toBe("12k")
    expect(formatTokens(123_456)).toBe("123k")
  })

  it("pasa a millones", () => {
    expect(formatTokens(1_000_000)).toBe("1M")
    expect(formatTokens(1_048_576)).toBe("1M")
    expect(formatTokens(2_500_000)).toBe("2.5M")
  })
})

describe("formatCost", () => {
  it("usa dos decimales", () => {
    expect(formatCost(0)).toBe("$0.00")
    expect(formatCost(1.5)).toBe("$1.50")
  })

  it("usa cuatro decimales para montos de menos de un centavo", () => {
    expect(formatCost(0.0034)).toBe("$0.0034")
  })
})

describe("formatBytes", () => {
  it("usa B, KB o MB", () => {
    expect(formatBytes(900)).toBe("900 B")
    expect(formatBytes(20_480)).toBe("20 KB")
    expect(formatBytes(3 * 1024 * 1024)).toBe("3 MB")
  })
})

describe("formatRelativeDate", () => {
  const now = new Date("2026-09-23T12:00:00Z").getTime()

  it("dice cuánto tiempo pasó", () => {
    expect(formatRelativeDate("2026-09-23T11:55:00Z", now)).toBe(
      "hace 5 minutos"
    )
    expect(formatRelativeDate("2026-09-22T12:00:00Z", now)).toBe("ayer")
  })
})

describe("formatShortDate", () => {
  const now = new Date(2026, 8, 27, 18, 0)

  it("hoy muestra la hora", () => {
    expect(
      formatShortDate(new Date(2026, 8, 27, 15, 5).toISOString(), now)
    ).toMatch(/^3:05/)
  })

  it("este año, día y mes corto", () => {
    expect(formatShortDate(new Date(2026, 8, 17).toISOString(), now)).toBe(
      "17 sept"
    )
  })

  it("otro año, con el año", () => {
    expect(formatShortDate(new Date(2025, 0, 5).toISOString(), now)).toBe(
      "5 ene 2025"
    )
  })
})

describe("tiempos y velocidad", () => {
  it("muestra milisegundos y segundos", () => {
    expect(formatMs(850)).toBe("850 ms")
    expect(formatMs(2400)).toBe("2.4 s")
    expect(formatMs(null)).toBe("—")
  })

  it("muestra la velocidad", () => {
    expect(formatSpeed(42.37)).toBe("42.4 tok/s")
  })
})

describe("plural", () => {
  it("usa el singular solo con 1", () => {
    expect(plural(1, "skill", "skills")).toBe("1 skill")
    expect(plural(0, "skill", "skills")).toBe("0 skills")
    expect(plural(3, "falló", "fallaron")).toBe("3 fallaron")
  })
})
