import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import type {
  JSONValue,
  LanguageModel,
  LanguageModelUsage,
  ProviderMetadata
} from "ai"
import "server-only"
import { getUsage } from "tokenlens"
import { SITE } from "@/config/site"
import { type Effort } from "@/libs/ai/efforts"
import { type ProviderCredential, findProvider } from "@/libs/ai/providers"

/** El modelo de un proveedor, listo para `streamText`. */
export function createLanguageModel(
  credential: ProviderCredential,
  modelId: string
): LanguageModel {
  const { apiKey } = credential

  switch (credential.provider) {
    case "openrouter":
      return createOpenRouter({ apiKey })(modelId, {
        plugins: [{ id: "file-parser", pdf: { engine: "pdf-text" } }],
        usage: { include: true }
      })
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
        apiKey: apiKey || undefined
      })(modelId)
    }
  }
}

/** Opciones de razonamiento: cada proveedor las pide a su manera. */
export function reasoningOptions(
  provider: string,
  effort: Effort
): Record<string, Record<string, JSONValue>> | undefined {
  switch (provider) {
    case "openrouter":
      return { openrouter: { reasoning: { effort } } }
    case "openai":
      return { openai: { reasoningEffort: effort } }
    case "anthropic":
      return {
        anthropic: {
          thinking: {
            type: "enabled",
            budgetTokens: SITE.ai.thinkingBudget[effort]
          }
        }
      }
    case "google":
      return {
        google: {
          thinkingConfig: {
            thinkingBudget: SITE.ai.thinkingBudget[effort],
            includeThoughts: true
          }
        }
      }
    default:
      return undefined
  }
}

/** Costo estimado en dólares con `tokenlens`; `null` si no se conoce el modelo. */
function estimateCost(model: string, usage: LanguageModelUsage): number | null {
  try {
    const cost = getUsage({
      modelId: model, // "openai:gpt-5": el mismo formato que usa tokenlens.
      usage: { input: usage.inputTokens ?? 0, output: usage.outputTokens ?? 0 }
    }).costUSD?.totalUSD
    return typeof cost === "number" ? cost : null
  } catch {
    return null
  }
}

/**
 * Lleva el costo de una respuesta: OpenRouter informa el real en cada paso
 * (`addStep`); para los demás se estima al final con `estimateCost`.
 */
export function createCostMeter(source: string, model: string) {
  let openRouterCost = 0

  return {
    addStep(providerMetadata: ProviderMetadata | undefined) {
      const usage = providerMetadata?.openrouter?.usage as
        { cost?: number } | undefined
      if (typeof usage?.cost === "number") openRouterCost += usage.cost
    },
    total(usage: LanguageModelUsage): number | null {
      return source === "openrouter"
        ? openRouterCost
        : estimateCost(model, usage)
    }
  }
}
