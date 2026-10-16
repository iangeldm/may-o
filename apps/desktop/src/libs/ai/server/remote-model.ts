import type {
  ImageModelV4,
  LanguageModelV4,
  LanguageModelV4StreamPart
} from "@ai-sdk/provider"
import { fromWire, toWire } from "@may-o/agent/protocol/wire"
import type { LanguageModelUsage } from "ai"
import "server-only"
import { readApiUrl } from "@/libs/api/create-api"
import { api } from "@/libs/api/server"
import { getAccessToken } from "@/libs/session"

/*
 * Los modelos de Work y el asistente de voz. Las herramientas corren en este
 * equipo (archivos, terminal, el computador), pero la clave del proveedor
 * nunca sale de May-O Server: cada paso del modelo va a `/api/models/stream`
 * y sus partes vuelven por líneas (ver `libs/ai/wire.ts`).
 */

/** Lo que se sabe de un modelo antes de usarlo, o por qué no se puede. */
type ModelCheck =
  | { source: string; modelId: string; spendWarning: string | null }
  | { error: string }

/** Revisa con el servidor la clave y el límite de gasto de ese modelo. */
export function checkModel(model: string): Promise<ModelCheck> {
  return api
    .post<ModelCheck>("/models/check", { model })
    .catch((error: Error) => ({ error: error.message }))
}

/**
 * El modelo de imágenes de la cuenta (`image_generate` sin clave en este
 * equipo): cada imagen va a `/api/models/image`, la clave se queda allá.
 */
export function remoteImageModel(model: string): ImageModelV4 {
  const [provider, ...rest] = model.split(":")
  return {
    specificationVersion: "v4",
    provider,
    modelId: rest.join(":"),
    maxImagesPerCall: 1,
    async doGenerate({ prompt, aspectRatio, abortSignal }) {
      const token = await getAccessToken()
      const response = await fetch(`${readApiUrl()}/api/models/image`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ model, prompt, aspectRatio }),
        signal: abortSignal
      })
      if (!response.ok) {
        const text = await response.text()
        throw new Error(errorOf(text) || "No pude crear la imagen.")
      }
      const { base64 } = (await response.json()) as { base64: string }
      return {
        images: [base64],
        warnings: [],
        response: { timestamp: new Date(), modelId: model, headers: undefined }
      }
    }
  }
}

/** El `{ error }` que manda el servidor, o el texto tal cual. */
function errorOf(text: string) {
  try {
    return (JSON.parse(text) as { error?: string }).error ?? text
  } catch {
    return text
  }
}

/** El modelo ("<proveedor>:<modelo>") listo para `streamText`. */
export function remoteLanguageModel(
  model: string,
  check: { source: string; modelId: string }
): LanguageModelV4 {
  return {
    specificationVersion: "v4",
    provider: check.source,
    modelId: check.modelId,
    // Sin direcciones propias: el AI SDK descarga los archivos y los manda.
    supportedUrls: {},
    doGenerate: () =>
      Promise.reject(new Error("Este modelo solo responde en streaming.")),
    async doStream({ abortSignal, ...options }) {
      const token = await getAccessToken()
      const response = await fetch(`${readApiUrl()}/api/models/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ model, options: toWire(options) }),
        signal: abortSignal
      })
      if (!response.ok || !response.body) {
        throw new Error(
          (await response.text()) || "No pudimos hablar con el modelo."
        )
      }
      return { stream: response.body.pipeThrough(parseLines()) }
    }
  }
}

/** Guarda en la cuenta el uso de una respuesta (solo cifras: el texto no sale del equipo). */
export async function recordUsage(
  model: string,
  metadata: { usage?: LanguageModelUsage; cost?: number | null } | undefined
): Promise<void> {
  await api
    .post("/usage", { model, usage: metadata?.usage, cost: metadata?.cost })
    .catch(() => undefined)
}

/** Bytes → una parte del stream por cada línea JSON. */
function parseLines(): TransformStream<Uint8Array, LanguageModelV4StreamPart> {
  const decoder = new TextDecoder()
  let pending = ""
  const emit = (
    line: string,
    controller: TransformStreamDefaultController<LanguageModelV4StreamPart>
  ) => {
    if (line.trim()) {
      controller.enqueue(
        fromWire(JSON.parse(line)) as LanguageModelV4StreamPart
      )
    }
  }

  return new TransformStream({
    transform(chunk, controller) {
      pending += decoder.decode(chunk, { stream: true })
      const lines = pending.split("\n")
      pending = lines.pop() ?? ""
      for (const line of lines) emit(line, controller)
    },
    flush(controller) {
      emit(pending + decoder.decode(), controller)
    }
  })
}
