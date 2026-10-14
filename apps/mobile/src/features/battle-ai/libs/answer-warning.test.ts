// Copiado de may-o/src/features/battle-ai/libs/answer-warning.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { answerWarning } from "./answer-warning"

describe("answerWarning", () => {
  it("warns when the model hit its token limit", () => {
    expect(answerWarning("Hola", "length")).toMatch(/límite de tokens/)
  })

  it("warns when a code block was left open", () => {
    expect(answerWarning("```html\n<p>hola</p>", "stop")).toMatch(/sin cerrar/)
  })

  it("returns null for a complete answer", () => {
    expect(answerWarning("```html\n<p>hola</p>\n```", "stop")).toBeNull()
    expect(answerWarning("Sin código", undefined)).toBeNull()
  })
})
