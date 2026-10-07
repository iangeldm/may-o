// Copiado de may-o/src/features/battle-ai/libs/instructions.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import {
  DEFAULT_INSTRUCTIONS,
  WEB_INSTRUCTIONS,
  buildInstructions
} from "./instructions"

describe("buildInstructions", () => {
  it("usa las de siempre si la persona no escribió nada", () => {
    expect(buildInstructions("  ", false)).toBe(DEFAULT_INSTRUCTIONS)
  })

  it("respeta las de la persona y suma las de página web", () => {
    expect(buildInstructions("Sé breve.", true)).toBe(
      `Sé breve.\n\n${WEB_INSTRUCTIONS}`
    )
  })
})
