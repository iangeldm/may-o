import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import type {
  ImageModelV4,
  LanguageModelV4,
  LanguageModelV4StreamPart
} from "@ai-sdk/provider"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import { fromWire, toWire } from "@may-o/agent/protocol/wire"
import { accessToken, api } from "./account"
import { type CliConfig, apiUrl, readConfig } from "./config"
import { findProvider, parseModelId } from "./providers"
import { providerKey } from "./secrets"

/*
 * El modelo de cada turno, por uno de tres caminos (como el escritorio):
 *
 *   - local (Ollama, LM Studio, llama.cpp…): directo, sin red ni cuenta
 *   - clave propia (variable de entorno o llavero): directo al proveedor
 *   - si no, con tu cuenta: por May-O Server (su clave, tu límite de gasto)
 */

export interface ResolvedModel {
  model: LanguageModelV4
  id: string
  source: string
  modelId: string
  /** Se llama desde este equipo (no pasa por la cuenta). */
  direct: boolean
}

/** De dónde salen las claves y qué caminos valen (el servidor los limita por persona). */
export interface ModelSources {
  /** La clave de un proveedor (en la terminal: variable de entorno o llavero). */
  key: (provider: string) => Promise<string | null>
  /** ¿Puede usar los servidores locales de este equipo? */
  local: boolean
  /** ¿Puede pasar por la cuenta de May-O de este equipo? */
  account: boolean
}

export const TERMINAL_SOURCES: ModelSources = {
  key: providerKey,
  local: true,
  account: true
}

export type ModelResolver = (
  id: string
) => Promise<ResolvedModel | { error: string }>

export async function resolveModel(
  id: string,
  config: CliConfig = readConfig(),
  sources: ModelSources = TERMINAL_SOURCES
): Promise<ResolvedModel | { error: string }> {
  const { source, modelId } = parseModelId(id)
  if (!modelId) return { error: `«${id}» no es un modelo.` }
  const provider = findProvider(source)
  const apiKey = await sources.key(source)

  if (provider?.kind === "local") {
    if (!sources.local) {
      return {
        error: "En este servidor no se pueden usar los modelos locales."
      }
    }
    const baseUrl = localBaseUrl(source, config)
    return {
      model: createOpenAICompatible({
        name: source,
        baseURL: baseUrl,
        apiKey: apiKey || undefined,
        includeUsage: true
      })(modelId),
      id,
      source,
      modelId,
      direct: true
    }
  }
  if (provider && apiKey) {
    return {
      model: directModel(source, apiKey, modelId, provider.baseUrl),
      id,
      source,
      modelId,
      direct: true
    }
  }
  if (sources.account && (await accessToken())) {
    const check = await api<
      | { source: string; modelId: string; spendWarning: string | null }
      | { error: string }
    >("/models/check", { body: { model: id } }).catch((error: Error) => ({
      error: error.message
    }))
    if ("error" in check) return check
    return {
      model: remoteModel(id, check),
      id,
      source: check.source,
      modelId: check.modelId,
      direct: false
    }
  }
  if (!sources.account) {
    return {
      error: provider
        ? `No hay clave de ${provider.name}: guárdala con PUT /v1/keys/${source}.`
        : `No conozco el proveedor «${source}».`
    }
  }
  return {
    error: provider
      ? `No hay clave de ${provider.name}: corre \`mayo setup\`, define ${source.toUpperCase()}_API_KEY o entra con \`mayo login\`.`
      : `No conozco el proveedor «${source}». Corre \`mayo setup\`.`
  }
}

export function localBaseUrl(source: string, config: CliConfig = readConfig()) {
  return (
    config.local?.[source]?.baseUrl ??
    findProvider(source)?.baseUrl ??
    ""
  ).replace(/\/+$/, "")
}

function directModel(
  source: string,
  apiKey: string,
  modelId: string,
  baseUrl: string
): LanguageModelV4 {
  switch (source) {
    case "openrouter":
      return createOpenRouter({ apiKey })(modelId, {
        usage: { include: true }
      }) as unknown as LanguageModelV4
    case "openai":
      return createOpenAI({ apiKey })(modelId)
    case "anthropic":
      return createAnthropic({ apiKey })(modelId)
    case "google":
      return createGoogleGenerativeAI({ apiKey })(modelId)
    default:
      return createOpenAICompatible({
        name: source,
        baseURL: baseUrl,
        apiKey,
        includeUsage: true
      })(modelId)
  }
}

/**
 * Por May-O Server: cada paso va a `/api/models/stream` y las partes vuelven
 * por líneas (@may-o/agent/protocol/wire). La clave no sale del servidor.
 */
function remoteModel(
  model: string,
  check: { source: string; modelId: string }
): LanguageModelV4 {
  return {
    specificationVersion: "v4",
    provider: check.source,
    modelId: check.modelId,
    supportedUrls: {},
    doGenerate: () =>
      Promise.reject(new Error("Este modelo solo responde en streaming.")),
    async doStream({ abortSignal, ...options }) {
      const token = await accessToken()
      const response = await fetch(`${apiUrl()}/api/models/stream`, {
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

/** Los modelos de un servidor local (GET /models); vacío si no responde. */
export async function listLocalModels(baseUrl: string): Promise<string[]> {
  try {
    const response = await fetch(`${baseUrl}/models`, {
      signal: AbortSignal.timeout(2500)
    })
    if (!response.ok) return []
    const data = (await response.json()) as { data?: { id?: string }[] }
    return (data.data ?? [])
      .map((item) => item.id)
      .filter((id): id is string => typeof id === "string")
  } catch {
    return []
  }
}

/**
 * El modelo de imágenes de `imageModel` (config.json): directo con la clave de
 * OpenAI o Google de este equipo. `null` si no hay clave o no lo sé crear.
 */
export async function resolveImageModel(
  id: string | undefined
): Promise<{ model: ImageModelV4; id: string } | null> {
  if (!id) return null
  const { source, modelId } = parseModelId(id)
  const apiKey = await providerKey(source).catch(() => null)
  if (!apiKey || !modelId) return null
  if (source === "openai") {
    return { model: createOpenAI({ apiKey }).image(modelId), id }
  }
  if (source === "google") {
    return { model: createGoogleGenerativeAI({ apiKey }).image(modelId), id }
  }
  return null
}
