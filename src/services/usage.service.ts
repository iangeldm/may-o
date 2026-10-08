import type { LanguageModelUsage } from "ai"
import { logger } from "@/libs/logger"
import { UsageEventModel } from "@/models/usage-event.model"
import { BaseService } from "./base.service"

/** Uso y costo de una respuesta (lo que el chat y la batalla guardan en su metadata). */
export interface UsageMetadata {
  usage?: LanguageModelUsage
  cost?: number | null
}

/** Lo que gasta cada respuesta (pestaña Uso y límites de gasto). */
export class UsageService extends BaseService {
  /** Nunca falla: perder una fila de uso no debe romper la respuesta. */
  async record(model: string, metadata: UsageMetadata | undefined) {
    try {
      await this.model(UsageEventModel).insert({
        model,
        usage: metadata?.usage,
        cost: metadata?.cost
      })
    } catch (error) {
      logger.warn({ err: error, model }, "No se guardó el uso")
    }
  }
}
