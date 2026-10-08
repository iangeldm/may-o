import type { JSONValue, LanguageModelUsage, ProviderMetadata } from "ai"
import "server-only"
import { getUsage } from "tokenlens"
import { SITE } from "@/config/site"
import { type Effort } from "@/libs/ai/efforts"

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
 * OpenRouter informa el costo real en cada paso; los demás se estiman al final.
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
