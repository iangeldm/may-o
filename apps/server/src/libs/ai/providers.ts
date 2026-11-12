import { LOCAL_MODELS_ENABLED } from "@/config/site"

/*
 * Catálogo de proveedores de IA. Para agregar uno: súmalo aquí, en
 * `server/provider-models.ts` y en `server/language-model.ts`.
 */

export type ProviderId =
  | "openrouter"
  | "openai"
  | "anthropic"
  | "google"
  | "groq"
  | "deepseek"
  | "mistral"
  | "xai"
  | "elevenlabs"
  | "ollama"
  | "lmstudio"
  | "llamacpp"
  | "vllm"
  | "localai"
  | "browser"

/** Credenciales con la clave completa. Solo servidor. */
export interface ProviderCredential {
  provider: ProviderId
  apiKey: string
  baseUrl: string | null
}

export interface Provider {
  id: ProviderId
  name: string
  /** gateway: muchos modelos (OpenRouter) · cloud: proveedor directo · local: en tu equipo · voice: solo voces · browser: en el navegador, sin clave. */
  kind: "gateway" | "cloud" | "local" | "voice" | "browser"
  keyPlaceholder: string
  keyUrl?: string
  /** URL de su API compatible con OpenAI. */
  baseUrl: string
  description: string
}

export const PROVIDERS: Provider[] = [
  {
    id: "openrouter",
    name: "OpenRouter",
    kind: "gateway",
    keyPlaceholder: "sk-or-v1-…",
    keyUrl: "https://openrouter.ai/keys",
    baseUrl: "https://openrouter.ai/api/v1",
    description: "Cientos de modelos; muchos son gratis."
  },
  {
    id: "openai",
    name: "OpenAI",
    kind: "cloud",
    keyPlaceholder: "sk-…",
    keyUrl: "https://platform.openai.com/api-keys",
    baseUrl: "https://api.openai.com/v1",
    description: "GPT y los modelos o de razonamiento."
  },
  {
    id: "anthropic",
    name: "Anthropic",
    kind: "cloud",
    keyPlaceholder: "sk-ant-…",
    keyUrl: "https://console.anthropic.com/settings/keys",
    baseUrl: "https://api.anthropic.com/v1",
    description: "Claude."
  },
  {
    id: "google",
    name: "Google",
    kind: "cloud",
    keyPlaceholder: "AIza…",
    keyUrl: "https://aistudio.google.com/apikey",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    description: "Gemini. Tiene una capa gratuita."
  },
  {
    id: "groq",
    name: "Groq",
    kind: "cloud",
    keyPlaceholder: "gsk_…",
    keyUrl: "https://console.groq.com/keys",
    baseUrl: "https://api.groq.com/openai/v1",
    description: "Modelos abiertos muy rápidos. Tiene una capa gratuita."
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    kind: "cloud",
    keyPlaceholder: "sk-…",
    keyUrl: "https://platform.deepseek.com/api_keys",
    baseUrl: "https://api.deepseek.com/v1",
    description: "DeepSeek Chat y Reasoner."
  },
  {
    id: "mistral",
    name: "Mistral",
    kind: "cloud",
    keyPlaceholder: "…",
    keyUrl: "https://console.mistral.ai/api-keys",
    baseUrl: "https://api.mistral.ai/v1",
    description: "Mistral y Codestral."
  },
  {
    id: "xai",
    name: "xAI",
    kind: "cloud",
    keyPlaceholder: "xai-…",
    keyUrl: "https://console.x.ai",
    baseUrl: "https://api.x.ai/v1",
    description: "Grok."
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    kind: "voice",
    keyPlaceholder: "sk_…",
    keyUrl: "https://elevenlabs.io/app/settings/api-keys",
    baseUrl: "https://api.elevenlabs.io/v1",
    description: "Voces muy realistas para que la IA hable."
  },
  {
    id: "ollama",
    name: "Ollama",
    kind: "local",
    keyPlaceholder: "Opcional",
    baseUrl: "http://localhost:11434/v1",
    description: "Modelos en tu equipo con Ollama."
  },
  {
    id: "lmstudio",
    name: "LM Studio",
    kind: "local",
    keyPlaceholder: "Opcional",
    baseUrl: "http://localhost:1234/v1",
    description: "El servidor local de LM Studio."
  },
  {
    id: "llamacpp",
    name: "llama.cpp",
    kind: "local",
    keyPlaceholder: "Opcional",
    baseUrl: "http://localhost:8080/v1",
    description: "llama-server de llama.cpp."
  },
  {
    id: "vllm",
    name: "vLLM",
    kind: "local",
    keyPlaceholder: "Opcional",
    baseUrl: "http://localhost:8000/v1",
    description: "Servidor compatible con OpenAI de vLLM."
  },
  {
    id: "localai",
    name: "LocalAI",
    kind: "local",
    keyPlaceholder: "Opcional",
    baseUrl: "http://localhost:8080/v1",
    description: "Servidor de LocalAI."
  },
  {
    id: "browser",
    name: "Navegador",
    kind: "browser",
    keyPlaceholder: "",
    baseUrl: "",
    description: "Modelos que corren en tu equipo con WebGPU, sin clave."
  }
]

// Los locales hacen que el servidor llame a `localhost` (ver config/site.ts).
export { LOCAL_MODELS_ENABLED } from "@/config/site"

export function availableProviders(): Provider[] {
  return PROVIDERS.filter(
    (provider) => provider.kind !== "local" || LOCAL_MODELS_ENABLED
  )
}

export function findProvider(id: string): Provider | undefined {
  return PROVIDERS.find((provider) => provider.id === id)
}

/**
 * La URL de la API de una clave. Solo los locales usan la que guardó la
 * persona: la de los demás es la del catálogo, así una `base_url` escrita
 * directo en la base de datos no lleva al servidor a otra parte (SSRF).
 */
export function apiBaseUrl(credential: ProviderCredential): string {
  const provider = findProvider(credential.provider)
  if (provider?.kind === "local" && LOCAL_MODELS_ENABLED) {
    return credential.baseUrl ?? provider.baseUrl
  }
  return provider?.baseUrl ?? ""
}

/** "openrouter:google/gemma-4:free" → { source, modelId }. Corta en el primer ":"; sin proveedor = OpenRouter. */
export function parseModelId(id: string): { source: string; modelId: string } {
  const index = id.indexOf(":")
  if (index === -1 || id.slice(0, index).includes("/")) {
    return { source: "openrouter", modelId: id }
  }
  return { source: id.slice(0, index), modelId: id.slice(index + 1) }
}
