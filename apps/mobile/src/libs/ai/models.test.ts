// Copiado de may-o/src/libs/ai/models.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { DEFAULT_MODEL, findModel, formatContext } from "@/libs/ai/models"

describe("formatContext", () => {
  it("muestra miles con K y millones con M", () => {
    expect(formatContext(262_144)).toBe("262K")
    expect(formatContext(1_048_576)).toBe("1M")
  })
})

describe("findModel", () => {
  it("encuentra el modelo por su id", () => {
    expect(findModel([DEFAULT_MODEL], DEFAULT_MODEL.id)).toBe(DEFAULT_MODEL)
  })

  it("encuentra respuestas viejas guardadas sin proveedor", () => {
    expect(findModel([DEFAULT_MODEL], "openrouter/free")).toBe(DEFAULT_MODEL)
  })

  it("arma uno con el id si ya no está en la lista", () => {
    expect(findModel([], "openai:gpt-5")).toMatchObject({
      id: "openai:gpt-5",
      name: "gpt-5",
      source: "openai"
    })
  })
})
