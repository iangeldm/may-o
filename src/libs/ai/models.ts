import { SITE } from "@/config/site"
import { type ProviderId, parseModelId } from "@/libs/ai/providers"

export interface ModelInfo {
  /** "<proveedor>:<modelo>", p. ej. "openai:gpt-5" u "openrouter:google/gemma-4:free". */
  id: string
  name: string
  /** Quién hizo el modelo ("Google", "Meta"…). */
  provider: string
  /** El servicio con cuya clave se usa. */
  source: ProviderId
  /** Tokens de contexto (0 si no se sabe). */
  contextLength: number
  vision: boolean
  /** Deja elegir el esfuerzo de razonamiento. */
  reasoning: boolean
  tools: boolean
  free: boolean
  /** Dólares por token de entrada y de salida, si el servicio los publica. */
  pricing?: { input: number; output: number }
  /** Se llama desde este equipo (local o clave propia): solo Work y la voz. */
  local?: boolean
}

// OpenRouter elige por ti un modelo gratuito disponible.
export const DEFAULT_MODEL: ModelInfo = {
  id: SITE.ai.defaultModelId,
  name: "Automático",
  provider: "OpenRouter",
  source: "openrouter",
  contextLength: 200_000,
  vision: true,
  reasoning: true,
  tools: true,
  free: true
}

/** 262144 → "262K", 1048576 → "1M". */
export function formatContext(tokens: number): string {
  if (tokens >= 1_000_000) return `${Math.round(tokens / 1_000_000)}M`
  return `${Math.round(tokens / 1000)}K`
}

/** Lo que sabe hacer: "262K contexto", "Ve imágenes", "Razona", "Usa herramientas". */
export function modelTraits(model: ModelInfo): string[] {
  return [
    model.contextLength ? `${formatContext(model.contextLength)} contexto` : "",
    model.vision ? "Ve imágenes" : "",
    model.reasoning ? "Razona" : "",
    model.tools ? "Usa herramientas" : ""
  ].filter(Boolean)
}

/** Busca un modelo por id; si ya no está, arma uno con el id para mostrar su nombre. */
export function findModel(models: ModelInfo[], id: string): ModelInfo {
  const found = models.find(
    (model) => model.id === id || model.id === `openrouter:${id}`
  )
  if (found) return found

  const { source, modelId } = parseModelId(id)
  return {
    id,
    name: modelId,
    provider: modelId.split("/")[0],
    source: source as ModelInfo["source"],
    free: false,
    contextLength: 0,
    vision: false,
    reasoning: false,
    tools: false
  }
}
