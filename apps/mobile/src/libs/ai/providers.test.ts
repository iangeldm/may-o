// Copiado de may-o/src/libs/ai/providers.test.ts (scripts/sync-shared.mjs). No editar aquí.
import { describe, expect, it } from "vitest"
import { findProvider, parseModelId } from "@/libs/ai/providers"

describe("parseModelId", () => {
  it("separa proveedor y modelo en el primer ':'", () => {
    expect(parseModelId("openai:gpt-5")).toEqual({
      source: "openai",
      modelId: "gpt-5"
    })
    expect(parseModelId("openrouter:google/gemma-4:free")).toEqual({
      source: "openrouter",
      modelId: "google/gemma-4:free"
    })
  })

  it("trata los ids viejos sin proveedor como de OpenRouter", () => {
    expect(parseModelId("openrouter/free")).toEqual({
      source: "openrouter",
      modelId: "openrouter/free"
    })
    expect(parseModelId("google/gemma-4:free")).toEqual({
      source: "openrouter",
      modelId: "google/gemma-4:free"
    })
  })
})

describe("findProvider", () => {
  it("encuentra un proveedor por su id", () => {
    expect(findProvider("anthropic")?.name).toBe("Anthropic")
  })

  it("devuelve undefined si no existe", () => {
    expect(findProvider("nadie")).toBeUndefined()
  })
})
