// Copiado de may-o/src/libs/ai/spend.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import {
  checkSpend,
  isFreeModel,
  monthStart,
  nextMonthLabel,
  spendByScope,
  spendStatuses
} from "./spend"

const spent = spendByScope([
  { model: "openai:gpt-5", cost: 7 },
  { model: "anthropic:claude-sonnet", cost: 2 },
  { model: "openrouter:google/gemma-4:free", cost: 0 },
  { model: "openai:gpt-5-mini", cost: 1 }
])

describe("spendByScope", () => {
  it("suma el total y cada proveedor", () => {
    expect(spent).toEqual({ all: 10, openai: 8, anthropic: 2, openrouter: 0 })
  })
})

describe("checkSpend", () => {
  it("frena al llegar al 100% del proveedor", () => {
    const statuses = spendStatuses([{ scope: "openai", amount: 8 }], spent)
    expect(checkSpend(statuses, "openai:gpt-5").blocked?.scope).toBe("openai")
  })

  it("avisa desde el 80% y cuenta el límite más lleno", () => {
    const statuses = spendStatuses(
      [
        { scope: "all", amount: 100 },
        { scope: "openai", amount: 9.5 }
      ],
      spent
    )
    const result = checkSpend(statuses, "openai:gpt-5")
    expect(result.blocked).toBeUndefined()
    expect(result.warning?.scope).toBe("openai")
  })

  it("el límite de un proveedor no toca a otro", () => {
    const statuses = spendStatuses([{ scope: "openai", amount: 5 }], spent)
    expect(checkSpend(statuses, "anthropic:claude-sonnet")).toEqual({})
  })

  it("los modelos gratis nunca se frenan", () => {
    const statuses = spendStatuses([{ scope: "all", amount: 1 }], spent)
    expect(checkSpend(statuses, "openrouter:google/gemma-4:free")).toEqual({})
    expect(checkSpend(statuses, "openrouter:openrouter/free")).toEqual({})
    expect(checkSpend(statuses, "openai:gpt-5").blocked?.scope).toBe("all")
  })
})

describe("isFreeModel", () => {
  it("reconoce los gratis de OpenRouter y los locales", () => {
    expect(isFreeModel("openrouter:meta/llama:free")).toBe(true)
    expect(isFreeModel("ollama:llama3")).toBe(true)
    expect(isFreeModel("openrouter:openai/gpt-5")).toBe(false)
  })
})

describe("monthStart", () => {
  it("usa la medianoche del día 1 en esa zona", () => {
    const now = new Date("2026-10-01T03:00:00Z") // 30 sept, 10 p. m. en Bogotá
    expect(monthStart(now, "America/Bogota")).toBe("2026-09-01T05:00:00.000Z")
    expect(monthStart(now, "UTC")).toBe("2026-10-01T00:00:00.000Z")
    expect(monthStart(now, "Europe/Madrid")).toBe("2026-09-30T22:00:00.000Z")
  })
})

describe("nextMonthLabel", () => {
  it("da el día 1 del mes siguiente en esa zona", () => {
    const now = new Date("2026-10-01T03:00:00Z") // 30 sept en Bogotá
    expect(nextMonthLabel(now, "America/Bogota")).toBe("1 de octubre")
    expect(nextMonthLabel(now, "UTC")).toBe("1 de noviembre")
  })
})
