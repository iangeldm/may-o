import { describe, expect, it } from "vitest"
import { formatCost, formatTokens } from "./format"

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
