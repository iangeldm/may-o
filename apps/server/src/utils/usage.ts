import type { LanguageModelUsage } from "ai"
import { logger } from "@/libs/logger"
import { UsageEventModel, type UsageSource } from "@/models/usage-event.model"
import type { RequestAuth } from "@/types/auth"

/** Uso y costo de una respuesta (lo que el chat y la batalla guardan en su metadata). */
export interface UsageMetadata {
  usage?: LanguageModelUsage
  cost?: number | null
}

/**
 * Guarda lo que gastó una respuesta (pestaña Uso y límites de gasto). Nunca
 * falla: perder una fila de uso no debe romper la respuesta.
 */
export async function recordUsage(
  auth: RequestAuth,
  model: string,
  metadata: UsageMetadata | undefined,
  source: UsageSource = "chat"
) {
  try {
    await UsageEventModel.insert(auth, {
      model,
      usage: metadata?.usage,
      cost: metadata?.cost,
      source
    })
  } catch (error) {
    logger.warn({ err: error, model }, "No se guardó el uso")
  }
}
