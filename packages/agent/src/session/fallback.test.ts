import type { LanguageModelV4 } from "@ai-sdk/provider"
import { describe, expect, it } from "vitest"
import { scriptedModel } from "../evals/scripted-model"
import { type FallbackSwitch, withFallback } from "./fallback"

function failing(error: Error): LanguageModelV4 {
  return {
    ...scriptedModel([{ text: "x" }]),
    doStream: () => Promise.reject(error)
  }
}

async function textOf(model: LanguageModelV4, signal?: AbortSignal) {
  const { stream } = await model.doStream({
    prompt: [{ role: "user", content: [{ type: "text", text: "hola" }] }],
    abortSignal: signal
  } as never)
  let text = ""
  const reader = stream.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value.type === "text-delta") text += value.delta
  }
  return text
}

describe("withFallback", () => {
  it("si el primero falla antes de responder, sigue con el respaldo y avisa", async () => {
    const switches: FallbackSwitch[] = []
    const model = withFallback(
      {
        id: "anthropic:claude",
        model: failing(new Error("401 invalid api key"))
      },
      [{ id: "ollama:llama3.2", model: scriptedModel([{ text: "respaldo" }]) }],
      (info) => switches.push(info)
    )
    expect(await textOf(model)).toBe("respaldo")
    expect(switches).toEqual([
      {
        from: "anthropic:claude",
        to: "ollama:llama3.2",
        reason: "la clave no sirve"
      }
    ])
  })

  it("si el primero responde, el respaldo ni se llama", async () => {
    const backup = scriptedModel([{ text: "no" }])
    const model = withFallback(
      { id: "a", model: scriptedModel([{ text: "principal" }]) },
      [{ id: "b", model: backup }]
    )
    expect(await textOf(model)).toBe("principal")
    expect(backup.calls).toHaveLength(0)
  })

  it("un error dentro del stream (antes del texto) también pasa al respaldo", async () => {
    const broken: LanguageModelV4 = {
      ...scriptedModel([{ text: "x" }]),
      doStream: async () => ({
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] })
            controller.enqueue({
              type: "error",
              error: new Error("fetch failed")
            })
            controller.close()
          }
        })
      })
    }
    const model = withFallback({ id: "a", model: broken }, [
      { id: "b", model: scriptedModel([{ text: "ok" }]) }
    ])
    expect(await textOf(model)).toBe("ok")
  })

  it("un contexto desbordado no cambia de modelo (se compacta)", async () => {
    const model = withFallback(
      { id: "a", model: failing(new Error("prompt is too long")) },
      [{ id: "b", model: scriptedModel([{ text: "no" }]) }]
    )
    await expect(textOf(model)).rejects.toThrow(/too long/)
  })

  it("cancelado no cambia de modelo", async () => {
    const controller = new AbortController()
    controller.abort()
    const model = withFallback({ id: "a", model: failing(new Error("503")) }, [
      { id: "b", model: scriptedModel([{ text: "no" }]) }
    ])
    await expect(textOf(model, controller.signal)).rejects.toThrow()
  })

  it("si todos fallan, lanza el último error", async () => {
    const model = withFallback(
      { id: "a", model: failing(new Error("503 primero")) },
      [{ id: "b", model: failing(new Error("ECONNREFUSED segundo")) }]
    )
    await expect(textOf(model)).rejects.toThrow(/segundo/)
  })
})

describe("envolver un modelo de clase", () => {
  it("conserva provider y modelId aunque sean getters", async () => {
    const { withRetry } = await import("./retry")
    class ClassModel {
      readonly specificationVersion = "v4" as const
      readonly modelId = "qwen3"
      readonly supportedUrls = {}
      get provider() {
        return "lmstudio.chat"
      }
      doGenerate = () => Promise.reject(new Error("no"))
      doStream = scriptedModel([{ text: "ok" }]).doStream
    }
    const inner = new ClassModel() as unknown as LanguageModelV4
    for (const wrapped of [
      withRetry(inner),
      withFallback({ id: "a", model: inner }, [])
    ]) {
      expect(wrapped.provider).toBe("lmstudio.chat")
      expect(wrapped.modelId).toBe("qwen3")
    }
  })
})
