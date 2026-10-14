import { describe, expect, it } from "vitest"
import { SpanishRelativeTimeFormat } from "./relative-time"

// Node sí trae Intl.RelativeTimeFormat completo: el polyfill debe decir lo mismo.
const UNITS = ["year", "month", "week", "day", "hour", "minute", "second"]
const VALUES = [-400, -45, -3, -2, -1, 0, 1, 2, 3, 12, 59]

describe("SpanishRelativeTimeFormat", () => {
  for (const numeric of ["auto", "always"] as const) {
    it(`coincide con Intl en español (numeric: ${numeric})`, () => {
      const real = new Intl.RelativeTimeFormat("es", { numeric })
      const ours = new SpanishRelativeTimeFormat("es", { numeric })
      for (const unit of UNITS) {
        for (const value of VALUES) {
          expect(ours.format(value, unit)).toBe(
            real.format(value, unit as Intl.RelativeTimeFormatUnit)
          )
        }
      }
    })
  }

  it("acepta las unidades en plural y rechaza las desconocidas", () => {
    const ours = new SpanishRelativeTimeFormat("es")
    expect(ours.format(-2, "days")).toBe("hace 2 días")
    expect(() => ours.format(1, "fortnight")).toThrow(RangeError)
  })
})
