import type { JSONValue, LanguageModelUsage, ProviderMetadata } from "ai"
import "server-only"
import { getUsage } from "tokenlens"
import { SITE } from "@/config/site"
import { type Effort } from "@/libs/ai/efforts"

/**
 * Opciones de razonamiento: cada proveedor las pide a su manera. `model` es
 * el id del proveedor (claude-opus-5-5…): Claude 4.6 en adelante piensa en
 * modo adaptativo y se gradúa con `effort` (un presupuesto fijo de tokens da
 * 400 en Opus 4.7+, Sonnet 5+ y Opus 5.5); los anteriores, con presupuesto.
 */
export function reasoningOptions(
  provider: string,
  effort: Effort,
  model = ""
): Record<string, Record<string, JSONValue>> | undefined {
  switch (provider) {
    case "openrouter":
      return { openrouter: { reasoning: { effort } } }
    case "openai":
      return { openai: { reasoningEffort: effort } }
    case "anthropic":
      return {
        anthropic: usesAdaptiveThinking(model)
          ? { thinking: { type: "adaptive", display: "summarized" }, effort }
          : {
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

/** ¿Claude 4.6 o posterior? (`claude-opus-4-8`, `claude-sonnet-5-5`; un id desconocido cuenta como nuevo). */
export function usesAdaptiveThinking(model: string): boolean {
  const match =
    /claude-(?:opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d{1,2})(?!\d))?/.exec(
      model.toLowerCase()
    )
  if (!match) return !/claude-(3|2|instant)/.test(model.toLowerCase())
  const major = Number(match[1])
  const minor = Number(match[2] ?? 0)
  return major > 4 || (major === 4 && minor >= 6)
}

/**
 * Costo estimado en dólares con `tokenlens`; `null` si no se conoce el modelo.
 * Lo leído del caché se cobra aparte (Claude: 0,1× la entrada; escribirlo, 1,25×).
 */
function estimateCost(model: string, usage: LanguageModelUsage): number | null {
  const details = usage.inputTokenDetails
  const cacheReads = details?.cacheReadTokens ?? 0
  const cacheWrites = details?.cacheWriteTokens ?? 0
  const input =
    details?.noCacheTokens ??
    Math.max(0, (usage.inputTokens ?? 0) - cacheReads - cacheWrites)
  try {
    const cost = getUsage({
      modelId: model, // "openai:gpt-5": el mismo formato que usa tokenlens.
      usage: {
        input,
        output: usage.outputTokens ?? 0,
        cacheReads,
        cacheWrites
      }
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
