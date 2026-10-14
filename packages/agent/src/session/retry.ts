// Adaptado de opencode (MIT, © 2025 opencode): packages/opencode/src/session/retry.ts
import type {
  LanguageModelV4,
  LanguageModelV4StreamPart
} from "@ai-sdk/provider"
import { AGENT_CONFIG } from "../config"

/*
 * Reintentos con criterio: hasta 5 intentos con espera 2 s × 2 (tope 30 s,
 * ±25% de azar), respetando `retry-after(-ms)`. Solo errores pasajeros
 * (5xx, sobrecarga, límite de velocidad, red). Un contexto desbordado nunca
 * se reintenta: eso se compacta. Solo se reintenta si el modelo todavía no
 * mandó nada (a mitad de una respuesta no se puede repetir).
 */

const LIMITS = AGENT_CONFIG.retry

const RETRYABLE = [
  /\b(429|500|502|503|504|524|529)\b/,
  /rate increased too quickly|rate.?limit|too many requests/i,
  /overloaded|service.?unavailable|internal.?(server.?)?error|server.?error|provider returned error|temporarily at capacity|resource.?exhausted/i,
  /terminated|fetch failed|network.?error|connection (error|refused|lost|reset)|socket hang up|econnreset|econnrefused|etimedout|enotfound|eai_again/i,
  /\b(request|response|connection|stream) (timeout|timed out)\b/i,
  /try (your request )?again/i
]

const OVERFLOW =
  /context.?(length|window)|maximum context|too many tokens|prompt is too long|input is too long|exceeds the (context|maximum)|context_length_exceeded|reduce the length/i

export interface RetryInfo {
  attempt: number
  /** Milisegundos hasta el próximo intento. */
  waitMs: number
  message: string
}

/** ¿Es un error de contexto desbordado? (se compacta, no se reintenta). */
export function isContextOverflow(error: unknown): boolean {
  return OVERFLOW.test(errorText(error))
}

/** ¿Vale la pena reintentar este error? */
export function isRetryable(error: unknown): boolean {
  if (isContextOverflow(error)) return false
  if ((error as { name?: string } | null)?.name === "AbortError") return false
  const status = (error as { statusCode?: number } | null)?.statusCode
  if (typeof status === "number" && status >= 500) return true
  if ((error as { isRetryable?: boolean } | null)?.isRetryable) return true
  return RETRYABLE.some((pattern) => pattern.test(errorText(error)))
}

/** Cuánto esperar antes del intento `attempt` (1, 2, 3…). */
export function retryDelay(
  attempt: number,
  error?: unknown,
  random = Math.random()
): number {
  const headers = (error as { responseHeaders?: Record<string, string> })
    ?.responseHeaders
  const afterMs = Number.parseFloat(headers?.["retry-after-ms"] ?? "")
  if (!Number.isNaN(afterMs)) return Math.min(afterMs, 120_000)
  const after = headers?.["retry-after"]
  if (after) {
    const seconds = Number.parseFloat(after)
    if (!Number.isNaN(seconds)) return Math.min(seconds * 1000, 120_000)
    const date = Date.parse(after) - Date.now()
    if (!Number.isNaN(date) && date > 0) return Math.min(date, 120_000)
  }
  const base = LIMITS.initialMs * 2 ** (attempt - 1)
  return Math.min(Math.ceil(base + base * 0.25 * random), LIMITS.maxMs)
}

/**
 * El modelo con reintentos. `onRetry` avisa a la UI ("reintentando en 4 s…")
 * y a la voz («el modelo está ocupado, sigo intentando»).
 */
export function withRetry(
  model: LanguageModelV4,
  onRetry?: (info: RetryInfo) => void
): LanguageModelV4 {
  return {
    ...modelFacts(model),
    doGenerate: model.doGenerate.bind(model),
    async doStream(options) {
      for (let attempt = 1; ; attempt++) {
        try {
          const result = await model.doStream(options)
          const first = await peek(result.stream)
          if (first.error) throw first.error
          return { ...result, stream: first.stream }
        } catch (error) {
          const last = attempt >= LIMITS.attempts
          if (last || !isRetryable(error) || options.abortSignal?.aborted) {
            throw error
          }
          const waitMs = retryDelay(attempt, error)
          onRetry?.({ attempt, waitMs, message: shortMessage(error) })
          await sleep(waitMs, options.abortSignal)
        }
      }
    }
  }
}

/**
 * Lo que identifica a un modelo, para envolverlo. Sin `...model`: los del AI
 * SDK son clases y `provider` / `supportedUrls` son getters que no se copian
 * (el AI SDK fallaba con «reading 'split'» sobre un `provider` vacío).
 */
export function modelFacts(model: LanguageModelV4) {
  return {
    specificationVersion: model.specificationVersion,
    provider: model.provider,
    modelId: model.modelId,
    supportedUrls: model.supportedUrls
  }
}

/**
 * Lee hasta la primera parte con contenido: si es un error, todavía se
 * puede reintentar. Devuelve un stream equivalente con lo ya leído.
 */
export async function peek(
  stream: ReadableStream<LanguageModelV4StreamPart>
): Promise<{
  stream: ReadableStream<LanguageModelV4StreamPart>
  error?: unknown
}> {
  const reader = stream.getReader()
  const buffered: LanguageModelV4StreamPart[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value.type === "error") {
      reader.releaseLock()
      return { stream: new ReadableStream(), error: value.error }
    }
    buffered.push(value)
    if (value.type !== "stream-start" && value.type !== "response-metadata") {
      break
    }
  }
  return {
    stream: new ReadableStream({
      start(controller) {
        for (const part of buffered) controller.enqueue(part)
      },
      async pull(controller) {
        const { done, value } = await reader.read()
        if (done) controller.close()
        else controller.enqueue(value)
      },
      cancel(reason) {
        return reader.cancel(reason)
      }
    })
  }
}

function errorText(error: unknown): string {
  if (!error) return ""
  if (typeof error === "string") return error
  const record = error as { message?: unknown; responseBody?: unknown }
  return [record.message, record.responseBody]
    .filter((item) => typeof item === "string")
    .join(" ")
}

function shortMessage(error: unknown) {
  const text = errorText(error)
  if (/overloaded|capacity|529/i.test(text)) return "El modelo está ocupado."
  if (/rate.?limit|429|too many/i.test(text)) return "Límite de velocidad."
  return "Falla pasajera del proveedor."
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer)
        reject(signal.reason)
      },
      { once: true }
    )
  })
}
