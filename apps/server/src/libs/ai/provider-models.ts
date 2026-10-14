import { SITE } from "@/config/site"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"
import {
  type ProviderCredential,
  type ProviderId,
  availableProviders,
  findProvider
} from "@/libs/ai/providers"

// La lista de modelos de cada proveedor, pedida con la clave del usuario.

const TIMEOUT = SITE.ai.modelsTimeoutMs

/** Los modelos de todas las claves. `failed`: proveedores que no respondieron. */
export async function listModels(
  credentials: ProviderCredential[],
  showPaidModels: boolean
): Promise<{ models: ModelInfo[]; failed: ProviderId[] }> {
  const usable = credentials.filter((credential) =>
    availableProviders().some(
      (item) => item.id === credential.provider && item.kind !== "voice"
    )
  )

  const results = await Promise.allSettled(
    usable.map((credential) => listForProvider(credential, showPaidModels))
  )

  const models: ModelInfo[] = []
  const failed: ProviderId[] = []
  results.forEach((result, index) => {
    if (result.status === "fulfilled") models.push(...result.value)
    else failed.push(usable[index].provider)
  })

  return { models, failed }
}

function checkResponse(response: Response) {
  if (!response.ok) throw new Error(`${response.status}`)
}

/** OpenAI, Groq, DeepSeek, Mistral, xAI y los locales usan la API de OpenAI. */
function listForProvider(
  credential: ProviderCredential,
  showPaidModels: boolean
): Promise<ModelInfo[]> {
  switch (credential.provider) {
    case "openrouter":
      return listOpenRouter(showPaidModels)
    case "anthropic":
      return listAnthropic(credential)
    case "google":
      return listGoogle(credential)
    default:
      return listOpenAICompatible(credential)
  }
}

/*
 * ---------------------------------------------------------------------------
 * OpenRouter: su lista es pública (no necesita la clave).
 * ---------------------------------------------------------------------------
 */

interface OpenRouterModel {
  id: string
  name: string
  context_length?: number
  pricing?: { prompt?: string; completion?: string }
  architecture?: { input_modalities?: string[]; output_modalities?: string[] }
  supported_parameters?: string[]
}

/** Los precios de OpenRouter (texto, dólares por token) como números. */
function tokenPrices(
  pricing: OpenRouterModel["pricing"]
): ModelInfo["pricing"] {
  const input = Number(pricing?.prompt)
  const output = Number(pricing?.completion)
  if (!Number.isFinite(input) || !Number.isFinite(output)) return undefined
  return { input, output }
}

// La lista pública de OpenRouter es la misma para todos: se guarda un rato.
let openRouterCache: { data: OpenRouterModel[]; until: number } | null = null

async function fetchOpenRouterModels(): Promise<OpenRouterModel[]> {
  if (openRouterCache && openRouterCache.until > Date.now()) {
    return openRouterCache.data
  }
  const response = await fetch("https://openrouter.ai/api/v1/models", {
    signal: AbortSignal.timeout(TIMEOUT)
  })
  checkResponse(response)

  const { data }: { data: OpenRouterModel[] } = (await response.json()) as {
    data: OpenRouterModel[]
  }
  openRouterCache = {
    data,
    until: Date.now() + SITE.ai.modelsCacheSeconds * 1000
  }
  return data
}

async function listOpenRouter(showPaidModels: boolean): Promise<ModelInfo[]> {
  const data = await fetchOpenRouterModels()

  const models = data
    .filter((model) => {
      const outputs = model.architecture?.output_modalities ?? ["text"]
      const onlyText = outputs.length === 1 && outputs[0] === "text"
      return onlyText && model.id !== "openrouter/free"
    })
    .map((model) => ({
      id: `openrouter:${model.id}`,
      name: model.name
        .replace(/^[^:]+:\s*/, "")
        .replace(/\s*\(free\)$/i, "")
        .trim(),
      provider: model.name.includes(":")
        ? model.name.split(":")[0].trim()
        : model.id.split("/")[0],
      source: "openrouter" as const,
      contextLength: model.context_length ?? 0,
      vision: model.architecture?.input_modalities?.includes("image") ?? false,
      reasoning:
        model.supported_parameters?.includes("reasoning_effort") ?? false,
      tools: model.supported_parameters?.includes("tools") ?? false,
      free:
        Number(model.pricing?.prompt ?? 1) === 0 &&
        Number(model.pricing?.completion ?? 1) === 0,
      pricing: tokenPrices(model.pricing)
    }))
    .filter((model) => showPaidModels || model.free)
    .sort((a, b) => a.name.localeCompare(b.name))

  return [DEFAULT_MODEL, ...models]
}

/*
 * ---------------------------------------------------------------------------
 * Anthropic: los Claude 3 y 3.5 no razonan; desde 3.7 sí.
 * ---------------------------------------------------------------------------
 */

async function listAnthropic(
  credential: ProviderCredential
): Promise<ModelInfo[]> {
  const response = await fetch(
    "https://api.anthropic.com/v1/models?limit=100",
    {
      headers: {
        "x-api-key": credential.apiKey,
        "anthropic-version": "2023-06-01"
      },
      signal: AbortSignal.timeout(TIMEOUT)
    }
  )
  checkResponse(response)

  const { data }: { data: { id: string; display_name?: string }[] } =
    (await response.json()) as { data: { id: string; display_name?: string }[] }

  return data.map((model) => ({
    id: `anthropic:${model.id}`,
    name: model.display_name ?? model.id,
    provider: "Anthropic",
    source: "anthropic" as const,
    contextLength: 200_000,
    vision: true,
    reasoning: !/claude-3-(?!7)/.test(model.id),
    tools: true,
    free: false
  }))
}

/*
 * ---------------------------------------------------------------------------
 * Google: Gemini 2.5 en adelante razona.
 * ---------------------------------------------------------------------------
 */

interface GoogleModel {
  name: string // "models/gemini-2.5-flash"
  displayName?: string
  inputTokenLimit?: number
  supportedGenerationMethods?: string[]
}

async function listGoogle(
  credential: ProviderCredential
): Promise<ModelInfo[]> {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200",
    {
      headers: { "x-goog-api-key": credential.apiKey },
      signal: AbortSignal.timeout(TIMEOUT)
    }
  )
  checkResponse(response)

  const { models }: { models: GoogleModel[] } = (await response.json()) as {
    models: GoogleModel[]
  }

  return models
    .filter(
      (model) =>
        model.name.includes("gemini") &&
        (model.supportedGenerationMethods ?? []).includes("generateContent") &&
        !/(tts|image|audio|embedding|live)/.test(model.name)
    )
    .map((model) => {
      const id = model.name.replace("models/", "")
      return {
        id: `google:${id}`,
        name: model.displayName ?? id,
        provider: "Google",
        source: "google" as const,
        contextLength: model.inputTokenLimit ?? 0,
        vision: true,
        reasoning: /gemini-(2\.5|[3-9])/.test(id),
        tools: true,
        free: false
      }
    })
}

/*
 * ---------------------------------------------------------------------------
 * Compatibles con OpenAI. De OpenAI solo los de chat; solo esos ven
 * imágenes (4o, 4.1, 5, o-series) y razonan (o-series, gpt-5).
 * ---------------------------------------------------------------------------
 */

interface OpenAIModel {
  id: string
  context_window?: number // Groq
  max_context_length?: number // Mistral
}

// Modelos que no son de chat.
const NOT_CHAT =
  /(audio|realtime|tts|whisper|transcribe|image|dall-e|embed|moderation|search|guard|ocr)/i

async function listOpenAICompatible(
  credential: ProviderCredential
): Promise<ModelInfo[]> {
  const provider = findProvider(credential.provider)
  if (!provider) return []

  const baseUrl = credential.baseUrl ?? provider.baseUrl
  const response = await fetch(`${baseUrl}/models`, {
    headers: credential.apiKey
      ? { Authorization: `Bearer ${credential.apiKey}` }
      : {},
    signal: AbortSignal.timeout(TIMEOUT)
  })
  checkResponse(response)

  const { data }: { data: OpenAIModel[] } = (await response.json()) as {
    data: OpenAIModel[]
  }

  return data
    .filter((model) => !NOT_CHAT.test(model.id))
    .filter(
      (model) =>
        provider.id !== "openai" || /^(gpt-|o\d|chatgpt-)/.test(model.id)
    )
    .map((model) => ({
      id: `${provider.id}:${model.id}`,
      name: model.id,
      provider: provider.name,
      source: provider.id,
      contextLength: model.context_window ?? model.max_context_length ?? 0,
      vision:
        provider.id === "openai" &&
        /^(gpt-4o|gpt-4\.1|gpt-5|o\d)/.test(model.id),
      reasoning: provider.id === "openai" && /^(o\d|gpt-5)/.test(model.id),
      // Los locales dependen del modelo: sin herramientas, por si acaso.
      tools: provider.kind !== "local",
      free: provider.kind === "local"
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
