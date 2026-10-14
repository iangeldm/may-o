import type { ModelInfo } from "./models"
import type { ProviderId } from "./providers"

/*
 * El catálogo abierto de models.dev (https://models.dev/api.json): precio,
 * contexto, si usa herramientas y si ve imágenes, por proveedor. Sirve para
 * listar los modelos de las claves propias del equipo y para saber el
 * contexto y el precio de cualquier "proveedor:modelo".
 */

export const MODELS_DEV_URL = "https://models.dev/api.json"

// Los nombres de models.dev → los nuestros (casi todos coinciden).
const PROVIDER_ALIASES: Record<string, ProviderId> = {
  openai: "openai",
  anthropic: "anthropic",
  google: "google",
  openrouter: "openrouter",
  groq: "groq",
  deepseek: "deepseek",
  mistral: "mistral",
  xai: "xai"
}

interface RawModel {
  id?: string
  name?: string
  attachment?: boolean
  reasoning?: boolean
  tool_call?: boolean
  open_weights?: boolean
  cost?: { input?: number; output?: number }
  limit?: { context?: number }
  modalities?: { input?: string[] }
}

interface RawProvider {
  name?: string
  models?: Record<string, RawModel>
}

/** Los modelos de cada proveedor que sabemos llamar, como `ModelInfo`. */
export function parseModelsDev(data: unknown): Map<ProviderId, ModelInfo[]> {
  const result = new Map<ProviderId, ModelInfo[]>()
  if (!data || typeof data !== "object") return result
  for (const [key, raw] of Object.entries(
    data as Record<string, RawProvider>
  )) {
    const source = PROVIDER_ALIASES[key]
    if (!source || !raw?.models) continue
    const models = Object.entries(raw.models)
      .map(([id, model]) => toModelInfo(source, raw.name ?? key, id, model))
      .sort((a, b) => a.name.localeCompare(b.name))
    result.set(source, models)
  }
  return result
}

/** Un modelo de la lista por su id completo ("openai:gpt-5"). */
export function findModelsDev(
  catalog: Map<ProviderId, ModelInfo[]>,
  id: string
): ModelInfo | null {
  for (const models of catalog.values()) {
    const found = models.find((model) => model.id === id)
    if (found) return found
  }
  return null
}

function toModelInfo(
  source: ProviderId,
  providerName: string,
  id: string,
  model: RawModel
): ModelInfo {
  const input = model.cost?.input
  const output = model.cost?.output
  // OpenRouter: "meta-llama/llama-4" → quien lo hizo es "meta-llama".
  const maker = id.includes("/") ? id.split("/")[0] : providerName
  return {
    id: `${source}:${model.id ?? id}`,
    name: model.name ?? id,
    provider: maker,
    source,
    contextLength: model.limit?.context ?? 0,
    vision:
      Boolean(model.attachment) ||
      Boolean(model.modalities?.input?.includes("image")),
    reasoning: Boolean(model.reasoning),
    tools: Boolean(model.tool_call),
    free: input === 0 && output === 0,
    // models.dev da dólares por millón de tokens; aquí van por token.
    ...(typeof input === "number" &&
      typeof output === "number" && {
        pricing: { input: input / 1_000_000, output: output / 1_000_000 }
      })
  }
}
