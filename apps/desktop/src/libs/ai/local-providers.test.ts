import { describe, expect, it } from "vitest"
import {
  isDirectModel,
  localProviders,
  validateLocalKey
} from "./local-providers"
import { parseModelsDev } from "./models-dev"

describe("localProviders", () => {
  it("lists local servers first and only clouds we can call directly", () => {
    const ids = localProviders().map((provider) => provider.id)
    expect(ids.slice(0, 2)).toEqual(["ollama", "lmstudio"])
    expect(ids).toContain("custom")
    expect(ids).toContain("anthropic")
    expect(ids).not.toContain("elevenlabs")
    expect(ids).not.toContain("browser")
  })
})

describe("validateLocalKey", () => {
  it("a local server takes its default address and an optional key", () => {
    expect(validateLocalKey({ provider: "ollama" })).toEqual({
      provider: "ollama",
      apiKey: "",
      baseUrl: "http://localhost:11434/v1"
    })
    expect(
      validateLocalKey({
        provider: "custom",
        baseUrl: "http://192.168.1.5:8000/v1/"
      })
    ).toMatchObject({ baseUrl: "http://192.168.1.5:8000/v1" })
  })

  it("rejects bad addresses, unknown providers and keys with spaces", () => {
    expect(
      validateLocalKey({ provider: "ollama", baseUrl: "ftp://x" })
    ).toHaveProperty("error")
    expect(
      validateLocalKey({ provider: "elevenlabs", apiKey: "k" })
    ).toHaveProperty("error")
    expect(validateLocalKey({ provider: "nada" })).toHaveProperty("error")
    expect(
      validateLocalKey({ provider: "openai", apiKey: "sk a" })
    ).toHaveProperty("error")
    expect(validateLocalKey(null)).toHaveProperty("error")
  })

  it("a cloud provider needs its key (and OpenRouter its prefix)", () => {
    expect(validateLocalKey({ provider: "anthropic" })).toHaveProperty("error")
    expect(
      validateLocalKey({ provider: "openrouter", apiKey: "sk-abc" })
    ).toHaveProperty("error")
    expect(
      validateLocalKey({
        provider: "anthropic",
        apiKey: " sk-ant-1 ",
        baseUrl: "http://x"
      })
    ).toEqual({ provider: "anthropic", apiKey: "sk-ant-1", baseUrl: null })
  })
})

describe("isDirectModel", () => {
  it("local models always go direct; cloud ones only with a key on this PC", () => {
    const none = new Set<string>()
    expect(isDirectModel("ollama:llama3.2", none)).toBe(true)
    expect(isDirectModel("anthropic:claude-opus-5-5", none)).toBe(false)
    expect(
      isDirectModel("anthropic:claude-opus-5-5", new Set(["anthropic"]))
    ).toBe(true)
    // Sin proveedor = OpenRouter.
    expect(isDirectModel("google/gemma-4:free", new Set(["openrouter"]))).toBe(
      true
    )
  })
})

describe("parseModelsDev", () => {
  const sample = {
    anthropic: {
      name: "Anthropic",
      models: {
        "claude-opus-5-5": {
          id: "claude-opus-5-5",
          name: "Claude Opus 5.5",
          attachment: true,
          reasoning: true,
          tool_call: true,
          cost: { input: 5, output: 25 },
          limit: { context: 1_000_000 }
        }
      }
    },
    openrouter: {
      name: "OpenRouter",
      models: {
        "meta-llama/llama-4:free": {
          name: "Llama 4 (free)",
          tool_call: false,
          cost: { input: 0, output: 0 },
          modalities: { input: ["text", "image"] }
        }
      }
    },
    "proveedor-raro": { models: { x: { name: "x" } } }
  }

  it("maps price per million to per token, context and capabilities", () => {
    const catalog = parseModelsDev(sample)
    expect([...catalog.keys()].sort()).toEqual(["anthropic", "openrouter"])
    expect(catalog.get("anthropic")![0]).toEqual({
      id: "anthropic:claude-opus-5-5",
      name: "Claude Opus 5.5",
      provider: "Anthropic",
      source: "anthropic",
      contextLength: 1_000_000,
      vision: true,
      reasoning: true,
      tools: true,
      free: false,
      pricing: { input: 0.000005, output: 0.000025 }
    })
    expect(catalog.get("openrouter")![0]).toMatchObject({
      id: "openrouter:meta-llama/llama-4:free",
      provider: "meta-llama",
      vision: true,
      tools: false,
      free: true
    })
  })

  it("survives garbage", () => {
    expect(parseModelsDev(null).size).toBe(0)
    expect(parseModelsDev("x").size).toBe(0)
  })
})
