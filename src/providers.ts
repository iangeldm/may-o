/*
 * Los proveedores que `mayo` sabe llamar directo desde este equipo: los de
 * la nube con tu clave y los servidores locales. El mismo catálogo que el
 * escritorio (may-o-desktop/src/libs/ai/providers.ts).
 */

export interface Provider {
  id: string
  name: string
  /** gateway: muchos modelos · cloud: proveedor directo · local: en tu equipo. */
  kind: "gateway" | "cloud" | "local"
  keyUrl?: string
  /** URL de su API compatible con OpenAI. */
  baseUrl: string
  /** Un modelo para empezar (setup). */
  suggested?: string
}

export const PROVIDERS: Provider[] = [
  {
    id: "openrouter",
    name: "OpenRouter",
    kind: "gateway",
    keyUrl: "https://openrouter.ai/keys",
    baseUrl: "https://openrouter.ai/api/v1",
    suggested: "anthropic/claude-sonnet-5-5"
  },
  {
    id: "anthropic",
    name: "Anthropic",
    kind: "cloud",
    keyUrl: "https://console.anthropic.com/settings/keys",
    baseUrl: "https://api.anthropic.com/v1",
    suggested: "claude-sonnet-5-5"
  },
  {
    id: "openai",
    name: "OpenAI",
    kind: "cloud",
    keyUrl: "https://platform.openai.com/api-keys",
    baseUrl: "https://api.openai.com/v1",
    suggested: "gpt-5"
  },
  {
    id: "google",
    name: "Google",
    kind: "cloud",
    keyUrl: "https://aistudio.google.com/apikey",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    suggested: "gemini-2.5-pro"
  },
  {
    id: "groq",
    name: "Groq",
    kind: "cloud",
    keyUrl: "https://console.groq.com/keys",
    baseUrl: "https://api.groq.com/openai/v1"
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    kind: "cloud",
    keyUrl: "https://platform.deepseek.com/api_keys",
    baseUrl: "https://api.deepseek.com/v1",
    suggested: "deepseek-chat"
  },
  {
    id: "mistral",
    name: "Mistral",
    kind: "cloud",
    keyUrl: "https://console.mistral.ai/api-keys",
    baseUrl: "https://api.mistral.ai/v1"
  },
  {
    id: "xai",
    name: "xAI",
    kind: "cloud",
    keyUrl: "https://console.x.ai",
    baseUrl: "https://api.x.ai/v1"
  },
  {
    id: "ollama",
    name: "Ollama",
    kind: "local",
    baseUrl: "http://localhost:11434/v1"
  },
  {
    id: "lmstudio",
    name: "LM Studio",
    kind: "local",
    baseUrl: "http://localhost:1234/v1"
  },
  {
    id: "llamacpp",
    name: "llama.cpp",
    kind: "local",
    baseUrl: "http://localhost:8080/v1"
  },
  {
    id: "vllm",
    name: "vLLM",
    kind: "local",
    baseUrl: "http://localhost:8000/v1"
  },
  {
    id: "custom",
    name: "Otro compatible con OpenAI",
    kind: "local",
    baseUrl: "http://localhost:8000/v1"
  }
]

export function findProvider(id: string): Provider | undefined {
  return PROVIDERS.find((provider) => provider.id === id)
}

/** "openrouter:google/gemma-4:free" → { source, modelId }. Corta en el primer ":"; sin proveedor = OpenRouter. */
export function parseModelId(id: string): { source: string; modelId: string } {
  const index = id.indexOf(":")
  if (index === -1 || id.slice(0, index).includes("/")) {
    return { source: "openrouter", modelId: id }
  }
  return { source: id.slice(0, index), modelId: id.slice(index + 1) }
}
