import {
  type FinishReason,
  type LanguageModelUsage,
  type ToolSet,
  type UIMessage,
  type UIMessageChunk,
  streamText,
  toUIMessageStream
} from "ai"
import { toFriendlyError } from "@/libs/ai/friendly-error"
import { createCostMeter, createLanguageModel } from "@/libs/ai/language-model"
import { createSpeedMeter } from "@/libs/ai/speed"
import { buildInstructions } from "@/libs/battle/instructions"
import { HttpError } from "@/libs/errors/http-error"
import { BaseService } from "./base.service"
import { CredentialService } from "./credential.service"
import { UsageService } from "./usage.service"

/** Las cifras de un modelo en la batalla (las mide el servidor). */
interface BattleMetadata {
  model?: string
  usage?: LanguageModelUsage
  cost?: number | null
  finishReason?: FinishReason
  tokensPerSecond?: number | null
}

export type BattleMessage = UIMessage<BattleMetadata>

export interface BattleInput {
  /** "<proveedor>:<modelo>". */
  model: string
  prompt: string
  webMode?: boolean
  instructions?: string
}

/**
 * Una batalla con un modelo, sin guardar. Aislada a propósito: sin skills,
 * herramientas, proyectos ni memoria (la batalla debe ser justa).
 */
export class BattleService extends BaseService {
  async answer(
    input: BattleInput,
    signal: AbortSignal
  ): Promise<ReadableStream<UIMessageChunk>> {
    // 1. La clave del proveedor del modelo elegido.
    const key = await new CredentialService(this.auth).forModel(input.model)
    if ("error" in key) throw HttpError.badRequest(key.error)
    const { credential, source, modelId } = key

    /*
     * 2. Responder en streaming. Sin reintentos automáticos: gastarían el cupo
     * gratis y falsearían el tiempo (para eso está Reintentar en la card).
     */
    const speed = createSpeedMeter()
    const cost = createCostMeter(source, input.model)
    const usage = new UsageService(this.auth)

    const result = streamText({
      model: createLanguageModel(credential, modelId),
      system: buildInstructions(
        input.instructions ?? "",
        Boolean(input.webMode)
      ),
      prompt: input.prompt.trim(),
      abortSignal: signal,
      maxRetries: 0,
      onChunk: ({ chunk }) => {
        const writes =
          chunk.type === "text-delta" || chunk.type === "reasoning-delta"
        if (writes) speed.wrote()
      }
    })

    return toUIMessageStream<ToolSet, BattleMessage>({
      stream: result.stream,
      messageMetadata: ({ part }) => {
        if (part.type === "start") return { model: input.model }
        if (part.type === "finish-step") cost.addStep(part.providerMetadata)
        if (part.type === "finish") {
          return {
            usage: part.totalUsage,
            cost: cost.total(part.totalUsage),
            finishReason: part.finishReason,
            tokensPerSecond: speed.finish(part.totalUsage.outputTokens ?? 0)
              .tokensPerSecond
          }
        }
      },
      // Lo que se cortó con Detener no cuenta en Uso.
      onEnd: async ({ responseMessage, isAborted }) => {
        if (!isAborted)
          await usage.record(input.model, responseMessage.metadata)
      },
      onError: toFriendlyError
    })
  }
}
