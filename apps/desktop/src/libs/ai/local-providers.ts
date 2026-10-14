import {
  PROVIDERS,
  type Provider,
  findProvider,
  parseModelId
} from "./providers"

/*
 * Los proveedores que se configuran en este equipo (no en la cuenta): los
 * locales (Ollama, LM Studio, llama.cpp o cualquier servidor compatible con
 * OpenAI) y las claves propias de los de la nube. Con ellos Work y la voz
 * llaman al modelo directo desde el PC, sin pasar por May-O Server. Lo usan
 * electron/local-keys.ts (validar) y el servidor local (decidir la ruta).
 */

/** Los de la nube que el escritorio sabe llamar directo. */
const DIRECT_CLOUD = new Set([
  "openrouter",
  "openai",
  "anthropic",
  "google",
  "groq",
  "deepseek",
  "mistral",
  "xai"
])

export interface LocalKeyInput {
  provider: string
  apiKey?: string
  baseUrl?: string | null
}

/** Lo que la página ve de una clave guardada (nunca la clave). */
export interface LocalKeySummary {
  provider: string
  keyHint: string
  baseUrl: string | null
  updatedAt: string
}

/** Una clave lista para llamar al proveedor (solo en el servidor local). */
export interface LocalCredential {
  provider: string
  apiKey: string
  baseUrl: string | null
}

/** Los que se pueden configurar en este equipo, en el orden en que se muestran. */
export function localProviders(): Provider[] {
  return PROVIDERS.filter(
    (provider) => provider.kind === "local" || DIRECT_CLOUD.has(provider.id)
  ).sort((a, b) => rank(a) - rank(b))
}

/** Revisa lo que llega de la página antes de cifrarlo y guardarlo. */
export function validateLocalKey(
  input: LocalKeyInput | null | undefined
): LocalCredential | { error: string } {
  const provider = findProvider(String(input?.provider ?? ""))
  if (
    !provider ||
    (provider.kind !== "local" && !DIRECT_CLOUD.has(provider.id))
  ) {
    return { error: "Ese proveedor no se puede usar desde este equipo." }
  }
  const apiKey = String(input?.apiKey ?? "").trim()
  if (apiKey.length > 500 || /\s/.test(apiKey)) {
    return { error: "La clave no es válida." }
  }
  if (provider.kind === "local") {
    const baseUrl = String(input?.baseUrl ?? "").trim() || provider.baseUrl
    if (!/^https?:\/\/[^\s/]+(:\d+)?(\/[^\s]*)?$/.test(baseUrl)) {
      return {
        error:
          "Escribe la dirección del servidor, p. ej. http://localhost:11434/v1"
      }
    }
    return {
      provider: provider.id,
      apiKey,
      baseUrl: baseUrl.replace(/\/+$/, "")
    }
  }
  if (!apiKey) return { error: `Pega tu clave de ${provider.name}.` }
  if (provider.id === "openrouter" && !apiKey.startsWith("sk-or-")) {
    return { error: "La clave de OpenRouter empieza por sk-or-." }
  }
  return { provider: provider.id, apiKey, baseUrl: null }
}

/**
 * ¿Este modelo se llama desde el equipo? Los locales siempre; los de la nube
 * si hay una clave propia de ese proveedor en este equipo.
 */
export function isDirectModel(
  modelId: string,
  configured: ReadonlySet<string>
): boolean {
  const { source } = parseModelId(modelId)
  return findProvider(source)?.kind === "local" || configured.has(source)
}

function rank(provider: Provider) {
  return provider.kind === "local" ? 0 : provider.kind === "gateway" ? 1 : 2
}
