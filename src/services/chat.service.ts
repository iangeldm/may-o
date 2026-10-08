import {
  type ToolSet,
  type UIMessageChunk,
  convertToModelMessages,
  isStepCount,
  streamText,
  toUIMessageStream
} from "ai"
import { SITE } from "@/config/site"
import type { Effort } from "@/libs/ai/efforts"
import { toFriendlyError } from "@/libs/ai/friendly-error"
import {
  createCostMeter,
  createLanguageModel,
  reasoningOptions
} from "@/libs/ai/language-model"
import { type TranscriptLine, isMemoryTurn } from "@/libs/ai/memory"
import { withoutPendingTools } from "@/libs/ai/messages"
import { createSpeedMeter } from "@/libs/ai/speed"
import { repairArtifactCall } from "@/libs/chat/artifact-tool"
import { hasContent, toTranscript } from "@/libs/chat/messages"
import { HttpError } from "@/libs/errors/http-error"
import { logger } from "@/libs/logger"
import { MessageModel } from "@/models/message.model"
import type { ChatMessage, PermissionMode, TurnTrigger } from "@/types/chat"
import { BaseService } from "./base.service"
import { ChatTurnService } from "./chat-turn.service"
import { CredentialService } from "./credential.service"
import { MemoryService } from "./memory.service"
import { ProfileService } from "./profile.service"
import { UsageService } from "./usage.service"

/** Lo que mandan los clientes: solo el último mensaje (el historial está guardado). */
export interface ChatInput {
  id: string
  message: ChatMessage
  trigger: TurnTrigger
  /** "<proveedor>:<modelo>", p. ej. "openai:gpt-5". */
  model: string
  effort?: Effort
  /** Viene del modo voz: respuesta corta y en texto plano. */
  voice?: boolean
  /** Solo cuenta al crear la conversación: el proyecto donde nace. */
  projectId?: string
  skillId?: string
  /** El modelo sabe usar herramientas (lo dice su ficha en el selector). */
  tools?: boolean
  /** Solo cuenta al crear la conversación: su modo de permisos. */
  permissionMode?: PermissionMode
  /** `message` reemplaza a uno que ya existe (editaste tu pregunta). */
  edit?: boolean
}

/** El chat: responde un mensaje en streaming y guarda la respuesta. */
export class ChatService extends BaseService {
  /**
   * El stream de la respuesta en el formato de `useChat` (AI SDK). OpenRouter
   * informa su costo real; los demás se estiman.
   */
  async answer(
    input: ChatInput,
    signal: AbortSignal
  ): Promise<ReadableStream<UIMessageChunk>> {
    // 1. Quién pide.
    const profile = await new ProfileService(this.auth).get()
    if (!profile) throw HttpError.unauthorized("Inicia sesión para chatear.")

    // 2. La clave del proveedor del modelo elegido.
    const key = await new CredentialService(this.auth).forModel(input.model)
    if ("error" in key) throw HttpError.badRequest(key.error)
    const { credential, credentials, source, modelId, spendWarning } = key

    /*
     * 3. La conversación, la pregunta guardada (o, al regenerar, la última
     * respuesta borrada), el historial y las instrucciones.
     */
    const turn = await new ChatTurnService(this.auth).prepare({
      profile,
      id: input.id,
      message: input.message,
      trigger: input.trigger,
      projectId: input.projectId,
      permissionMode: input.permissionMode,
      skillId: input.skillId,
      edit: input.edit,
      voice: input.voice,
      canUseTools: Boolean(input.tools),
      credentials
    })
    if (!turn) throw HttpError.notFound("No encontramos esta conversación.")
    const { messages, system, tools, versions } = turn

    // 4. Las memorias se reescriben después de responder (no al seguir tras un permiso).
    const languageModel = createLanguageModel(credential, modelId)
    const memories = new MemoryService(this.auth)
    const asked = input.message.role === "user"
    const scheduled = [
      asked && turn.projectId
        ? memories.scheduleProject(turn.projectId, languageModel, signal)
        : null,
      asked && profile.memoryEnabled
        ? memories.scheduleUser(languageModel, signal)
        : null
    ].filter((memory) => memory !== null)
    const finishMemories = (transcript: TranscriptLine[] | null) =>
      scheduled.forEach((memory) => memory.finish(transcript))

    // 5. Responder en streaming, midiendo velocidad y costo.
    const speed = createSpeedMeter()
    const cost = createCostMeter(source, input.model)
    const result = streamText({
      model: languageModel,
      system,
      messages: await convertToModelMessages(withoutPendingTools(messages)),
      tools,
      // Con herramientas, varios pasos: llamar, leer el resultado y seguir.
      stopWhen: tools ? isStepCount(SITE.ai.maxToolSteps) : undefined,
      abortSignal: signal,
      // Una llamada rota a `artifact` se repara en vez de cortar la respuesta.
      experimental_repairToolCall: repairArtifactCall,
      providerOptions: input.effort
        ? reasoningOptions(source, input.effort)
        : undefined,
      onChunk: ({ chunk }) => {
        const writes =
          chunk.type === "text-delta" ||
          chunk.type === "reasoning-delta" ||
          chunk.type === "tool-input-delta"
        if (writes) speed.wrote()
      }
    })

    const chatId = input.id
    const usage = new UsageService(this.auth)
    const saved = this.model(MessageModel)

    return toUIMessageStream<ToolSet, ChatMessage>({
      stream: result.stream,
      tools,
      originalMessages: messages,
      generateMessageId: () => crypto.randomUUID(),
      messageMetadata: ({ part }) => {
        if (part.type === "start") {
          // Al regenerar, la respuesta nueva guarda las anteriores ("‹ 2/2 ›").
          return {
            model: input.model,
            createdAt: new Date().toISOString(),
            ...(versions.length > 0 && { versions }),
            ...(spendWarning && { spendWarning })
          }
        }
        if (part.type === "finish-step") cost.addStep(part.providerMetadata)
        if (part.type === "finish") {
          return {
            usage: part.totalUsage,
            cost: cost.total(part.totalUsage),
            ...speed.finish(part.totalUsage.outputTokens ?? 0)
          }
        }
      },
      sendSources: true,
      onEnd: async ({ messages: all, responseMessage }) => {
        // Se guarda si tiene texto o herramientas (p. ej. una esperando permiso).
        if (!hasContent(responseMessage)) return finishMemories(null)
        try {
          await saved.save(chatId, responseMessage)
          await usage.record(input.model, responseMessage.metadata)
        } catch (error) {
          logger.error({ err: error, chatId }, "No se guardó la respuesta")
        }

        const answers = all.filter((item) => item.role === "assistant").length
        finishMemories(isMemoryTurn(answers) ? toTranscript(all) : null)
      },
      onError: (error) => {
        finishMemories(null)
        return toFriendlyError(error)
      }
    })
  }
}
