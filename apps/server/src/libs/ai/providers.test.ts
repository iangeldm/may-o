import { describe, expect, it } from "vitest"
import { apiBaseUrl, findProvider, parseModelId } from "@/libs/ai/providers"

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

describe("apiBaseUrl", () => {
  it("ignora la base_url guardada de un proveedor de la nube", () => {
    expect(
      apiBaseUrl({
        provider: "groq",
        apiKey: "k",
        baseUrl: "http://169.254.169.254/latest"
      })
    ).toBe("https://api.groq.com/openai/v1")
  })

  it("sin modelos locales tampoco usa la de un local", () => {
    expect(
      apiBaseUrl({
        provider: "ollama",
        apiKey: "",
        baseUrl: "http://10.0.0.1:11434/v1"
      })
    ).not.toContain("10.0.0.1")
  })
})
