import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4Content,
  LanguageModelV4StreamPart
} from "@ai-sdk/provider"

/*
 * Un modelo de mentira que sigue un guion: en cada paso llama a ciertas
 * herramientas o responde un texto. Sirve para probar el bucle del agente de
 * punta a punta (permisos, guardas, edición, tareas…) sin red ni costo.
 */

export type ScriptStep =
  | { tools: { name: string; input: Record<string, unknown> }[] }
  | { text: string }
  /** Falla el paso (para probar reintentos). */
  | { error: Error }

export interface ScriptedModel extends LanguageModelV4 {
  /** Lo que recibió el modelo en cada paso (mensajes, herramientas activas…). */
  calls: LanguageModelV4CallOptions[]
}

export function scriptedModel(script: ScriptStep[]): ScriptedModel {
  const calls: LanguageModelV4CallOptions[] = []
  let step = 0
  return {
    specificationVersion: "v4",
    provider: "guion",
    modelId: "guion:pruebas",
    supportedUrls: {},
    calls,
    // Los subagentes usan generateText: las mismas partes, sin stream.
    async doGenerate(options) {
      calls.push(options)
      const current = script[Math.min(step, script.length - 1)]
      step += 1
      if ("error" in current) throw current.error
      const parts = partsFor(current, step)
      const finish = parts.find((part) => part.type === "finish")
      return {
        content: parts.flatMap((part): LanguageModelV4Content[] =>
          part.type === "tool-call"
            ? [part]
            : part.type === "text-delta"
              ? [{ type: "text" as const, text: part.delta }]
              : []
        ),
        finishReason: finish!.finishReason,
        usage: finish!.usage,
        warnings: []
      }
    },
    async doStream(options) {
      calls.push(options)
      const current = script[Math.min(step, script.length - 1)]
      step += 1
      if ("error" in current) throw current.error
      return { stream: toStream(partsFor(current, step)) }
    }
  }
}

function partsFor(
  current: Exclude<ScriptStep, { error: Error }>,
  step: number
): LanguageModelV4StreamPart[] {
  const usage = {
    inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 5, text: 5, reasoning: 0 }
  }
  if ("text" in current) {
    return [
      { type: "stream-start", warnings: [] },
      { type: "text-start", id: `t${step}` },
      { type: "text-delta", id: `t${step}`, delta: current.text },
      { type: "text-end", id: `t${step}` },
      { type: "finish", usage, finishReason: { unified: "stop", raw: "stop" } }
    ]
  }
  return [
    { type: "stream-start", warnings: [] },
    ...current.tools.map((call, index): LanguageModelV4StreamPart => ({
      type: "tool-call",
      toolCallId: `c${step}-${index}`,
      toolName: call.name,
      input: JSON.stringify(call.input)
    })),
    {
      type: "finish",
      usage,
      finishReason: { unified: "tool-calls", raw: "tool_calls" }
    }
  ]
}

function toStream(parts: LanguageModelV4StreamPart[]) {
  return new ReadableStream<LanguageModelV4StreamPart>({
    start(controller) {
      for (const part of parts) controller.enqueue(part)
      controller.close()
    }
  })
}
