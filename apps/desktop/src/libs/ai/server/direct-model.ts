import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import type { ImageModelV4, LanguageModelV4 } from "@ai-sdk/provider"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import "server-only"
import type { LocalCredential } from "@/libs/ai/local-providers"
import { findProvider } from "@/libs/ai/providers"

/*
 * El modelo llamado directo desde este equipo (Work y la voz): un servidor
 * local (Ollama, LM Studio…) o un proveedor de la nube con la clave propia del
 * equipo. Igual que `createLanguageModel` de May-O Server.
 */

export function createDirectModel(
  credential: LocalCredential,
  modelId: string
): LanguageModelV4 {
  const { apiKey } = credential
  switch (credential.provider) {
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
    default: {
      const provider = findProvider(credential.provider)
      return createOpenAICompatible({
        name: credential.provider,
        baseURL: credential.baseUrl ?? provider?.baseUrl ?? "",
        apiKey: apiKey || undefined,
        // Ollama, LM Studio y llama.cpp mandan el uso al final si se pide.
        includeUsage: true
      })(modelId)
    }
  }
}

/** El modelo de imágenes de un proveedor con clave en este equipo (`null`: no tiene). */
export function createDirectImageModel(
  credential: LocalCredential,
  modelId: string
): ImageModelV4 | null {
  const { apiKey } = credential
  switch (credential.provider) {
    case "openai":
      return createOpenAI({ apiKey }).image(modelId)
    case "google":
      return createGoogleGenerativeAI({ apiKey }).image(modelId)
    default:
      return null
  }
}
