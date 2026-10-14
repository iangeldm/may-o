// Copiado de may-o/src/libs/ai/spend.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { nextMonthLabel, scopeLabel } from "./spend"

describe("scopeLabel", () => {
  it("nombra el límite total o el del proveedor", () => {
    expect(scopeLabel("all")).toBe("tu límite mensual")
    expect(scopeLabel("openai")).toBe("tu límite de OpenAI")
  })
})

describe("nextMonthLabel", () => {
  it("da el día 1 del mes siguiente en esa zona", () => {
    const now = new Date("2026-10-01T03:00:00Z") // 30 sept en Bogotá
    expect(nextMonthLabel(now, "America/Bogota")).toBe("1 de octubre")
    expect(nextMonthLabel(now, "UTC")).toBe("1 de noviembre")
  })
})
