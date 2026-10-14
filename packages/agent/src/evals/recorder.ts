import type {
  LanguageModelV4,
  LanguageModelV4StreamPart
} from "@ai-sdk/provider"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { fromWire, toWire } from "../protocol/wire"

/*
 * Grabar y reproducir (como el http-recorder de opencode): en vivo, cada paso
 * del modelo se guarda en evals/recordings/<tarea>.json; después las evals se
 * repiten sin red ni costo con esa grabación. Cambiar un prompt y volver a
 * grabar muestra si el agente mejora o empeora.
 */

type Recording = LanguageModelV4StreamPart[][]

export function recordingPath(task: string) {
  return path.join(
    fileURLToPath(new URL("./recordings", import.meta.url)),
    `${task}.json`
  )
}

export function hasRecording(task: string) {
  return existsSync(recordingPath(task))
}

/** El modelo real, guardando lo que responde en cada paso. */
export function recordingModel(
  inner: LanguageModelV4,
  task: string
): LanguageModelV4 {
  const steps: Recording = []
  const save = () => {
    const file = recordingPath(task)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(toWire(steps), null, 1))
  }
  return {
    ...inner,
    doGenerate: inner.doGenerate.bind(inner),
    async doStream(options) {
      const result = await inner.doStream(options)
      const parts: LanguageModelV4StreamPart[] = []
      steps.push(parts)
      return {
        ...result,
        stream: result.stream.pipeThrough(
          new TransformStream({
            transform(part, controller) {
              if (part.type !== "raw") parts.push(part)
              controller.enqueue(part)
            },
            flush: save
          })
        )
      }
    }
  }
}

/** Repite una grabación paso a paso. */
export function replayModel(task: string): LanguageModelV4 {
  const steps = fromWire(
    JSON.parse(readFileSync(recordingPath(task), "utf8"))
  ) as Recording
  let step = 0
  return {
    specificationVersion: "v4",
    provider: "grabacion",
    modelId: task,
    supportedUrls: {},
    doGenerate: () => Promise.reject(new Error("Solo streaming.")),
    async doStream() {
      const parts = steps[Math.min(step, steps.length - 1)] ?? []
      step += 1
      return {
        stream: new ReadableStream({
          start(controller) {
            for (const part of parts) controller.enqueue(part)
            controller.close()
          }
        })
      }
    }
  }
}

/**
 * El modelo de verdad a través de May-O Server (como remote-model.ts, sin
 * Next): MAYO_EVAL_TOKEN (la sesión), MAYO_EVAL_MODEL ("proveedor:modelo") y
 * MAYO_API_URL (si falta, NEXT_PUBLIC_API_URL; si falta, producción).
 */
export function liveModel(): LanguageModelV4 | null {
  const token = process.env.MAYO_EVAL_TOKEN
  const model = process.env.MAYO_EVAL_MODEL
  const api =
    process.env.MAYO_API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    "https://may-o-server.vercel.app"
  if (!token || !model) return null
  return {
    specificationVersion: "v4",
    provider: model.split(":")[0],
    modelId: model,
    supportedUrls: {},
    doGenerate: () => Promise.reject(new Error("Solo streaming.")),
    async doStream({ abortSignal, ...options }) {
      const response = await fetch(`${api}/api/models/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ model, options: toWire(options) }),
        signal: abortSignal
      })
      if (!response.ok || !response.body) {
        throw new Error((await response.text()) || "Sin respuesta del modelo.")
      }
      const decoder = new TextDecoder()
      let pending = ""
      return {
        stream: response.body.pipeThrough(
          new TransformStream<Uint8Array, LanguageModelV4StreamPart>({
            transform(chunk, controller) {
              pending += decoder.decode(chunk, { stream: true })
              const lines = pending.split("\n")
              pending = lines.pop() ?? ""
              for (const line of lines) {
                if (line.trim())
                  controller.enqueue(fromWire(JSON.parse(line)) as never)
              }
            },
            flush(controller) {
              if (pending.trim())
                controller.enqueue(fromWire(JSON.parse(pending)) as never)
            }
          })
        )
      }
    }
  }
}
