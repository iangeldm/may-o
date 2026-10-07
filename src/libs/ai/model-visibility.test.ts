// Copiado de may-o/src/libs/ai/model-visibility.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { groupBySource, visibleModels } from "./model-visibility"
import { DEFAULT_MODEL, type ModelInfo } from "./models"

function model(id: string, source: ModelInfo["source"]): ModelInfo {
  return {
    id,
    name: id,
    provider: source,
    source,
    contextLength: 0,
    vision: false,
    reasoning: false,
    tools: false,
    free: false
  }
}

const models = [
  model("openrouter:a", "openrouter"),
  model("openai:b", "openai"),
  model("openrouter:c", "openrouter")
]

describe("visibleModels", () => {
  it("quita los ocultos", () => {
    expect(visibleModels(models, ["openai:b"]).map((item) => item.id)).toEqual([
      "openrouter:a",
      "openrouter:c"
    ])
  })

  it("sin ocultos devuelve la misma lista", () => {
    expect(visibleModels(models, [])).toBe(models)
  })

  it("si se ocultan todos queda el automático", () => {
    const all = models.map((item) => item.id)
    expect(visibleModels(models, all)).toEqual([DEFAULT_MODEL])
  })
})

describe("groupBySource", () => {
  it("agrupa por servicio en el orden en que aparecen", () => {
    const groups = groupBySource(models)
    expect(groups.map((group) => group.source)).toEqual([
      "openrouter",
      "openai"
    ])
    expect(groups[0].models).toHaveLength(2)
  })
})
