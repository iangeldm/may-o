import {
  type FinishReason,
  type LanguageModelUsage,
  type ToolSet,
  type UIMessage,
  convertToModelMessages,
  isStepCount,
  streamText,
  toTextStream,
  toUIMessageStream
} from "ai"
import type { Request, Response } from "express"
import { SITE } from "@/config/site"
import { toFriendlyError } from "@/libs/ai/friendly-error"
import {
  createCostMeter,
  createLanguageModel,
  reasoningOptions
} from "@/libs/ai/language-model"
import { type TranscriptLine, isMemoryTurn } from "@/libs/ai/memory"
import { messageText, withoutPendingTools } from "@/libs/ai/messages"
import { createSpeedMeter } from "@/libs/ai/speed"
import { buildInstructions } from "@/libs/battle/instructions"
import { repairArtifactCall } from "@/libs/chat/artifact-tool"
import { cleanTitle, hasContent, toTranscript } from "@/libs/chat/messages"
import { buildTitlePrompt } from "@/libs/chat/title-prompt"
import { HttpError } from "@/libs/errors/http-error"
import { logger } from "@/libs/logger"
import { abortOnClose } from "@/libs/stream"
import {
  VOICE_PROVIDERS,
  speechErrorMessage,
  synthesize
} from "@/libs/voice/cloud-voices"
import { ChatModel } from "@/models/chat.model"
import { MessageModel } from "@/models/message.model"
import { ProviderKeyModel } from "@/models/provider-key.model"
import type { ChatMessage } from "@/types/chat"
import { prepareTurn } from "@/utils/chat-turn"
import { getModelCredential } from "@/utils/credentials"
import { getAuth, sendBytes, sendTextStream, sendUIStream } from "@/utils/http"
import { scheduleProjectMemory, scheduleUserMemory } from "@/utils/memory"
import { getProfile } from "@/utils/profile"
import { recordUsage } from "@/utils/usage"
import type { BattleBody } from "@/validators/battle.schema"
import type { ChatBody } from "@/validators/chat.schema"

/** Las cifras de un modelo en la batalla (las mide el servidor). */
type BattleMessage = UIMessage<{
  model?: string
  usage?: LanguageModelUsage
  cost?: number | null
  finishReason?: FinishReason
  tokensPerSecond?: number | null
}>

/*
 * Lo que llama a un modelo o a una voz: el chat, la batalla, los títulos y
 * la voz de la nube. Responden en streaming; si el cliente se va, el modelo
 * deja de escribir (`abortOnClose`).
 */
export class AiController {
  /**
   * POST /api/chat — la respuesta en streaming (formato de `useChat`).
   * OpenRouter informa su costo real; los demás se estiman.
   */
  static async chat(req: Request, res: Response) {
    const auth = getAuth(req)
    const body = req.body as ChatBody
    const message = body.message as ChatMessage
    const signal = abortOnClose(res)

    // 1. Quién pide.
    const profile = await getProfile(auth)
    if (!profile) throw HttpError.unauthorized("Inicia sesión para chatear.")

    // 2. La clave del proveedor del modelo elegido.
    const key = await getModelCredential(auth, body.model)
    if ("error" in key) throw HttpError.badRequest(key.error)
    const { credential, credentials, source, modelId, spendWarning } = key

    /*
     * 3. La conversación, la pregunta guardada (o, al regenerar, la última
     * respuesta borrada), el historial y las instrucciones.
     */
    const turn = await prepareTurn(auth, {
      profile,
      id: body.id,
      message,
      trigger: body.trigger,
      projectId: body.projectId,
      permissionMode: body.permissionMode,
      skillId: body.skillId,
      edit: body.edit,
      voice: body.voice,
      canUseTools: Boolean(body.tools),
      credentials
    })
    if (!turn) throw HttpError.notFound("No encontramos esta conversación.")
    const { messages, system, tools, versions } = turn

    // 4. Las memorias se reescriben después de responder (no al seguir tras un permiso).
    const languageModel = createLanguageModel(credential, modelId)
    const asked = message.role === "user"
    const memories = [
      asked && turn.projectId
        ? scheduleProjectMemory(auth, turn.projectId, languageModel, signal)
        : null,
      asked && profile.memoryEnabled
        ? scheduleUserMemory(auth, languageModel, signal)
        : null
    ].filter((memory) => memory !== null)
    const finishMemories = (transcript: TranscriptLine[] | null) =>
      memories.forEach((memory) => memory.finish(transcript))

    // 5. Responder en streaming, midiendo velocidad y costo.
    const speed = createSpeedMeter()
    const cost = createCostMeter(source, body.model)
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
      providerOptions: body.effort
        ? reasoningOptions(source, body.effort, modelId)
        : undefined,
      onChunk: ({ chunk }) => {
        const writes =
          chunk.type === "text-delta" ||
          chunk.type === "reasoning-delta" ||
          chunk.type === "tool-input-delta"
        if (writes) speed.wrote()
      }
    })

    const stream = toUIMessageStream<ToolSet, ChatMessage>({
      stream: result.stream,
      tools,
      originalMessages: messages,
      generateMessageId: () => crypto.randomUUID(),
      messageMetadata: ({ part }) => {
        if (part.type === "start") {
          // Al regenerar, la respuesta nueva guarda las anteriores ("‹ 2/2 ›").
          return {
            model: body.model,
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
          await MessageModel.save(auth, body.id, responseMessage)
          await recordUsage(auth, body.model, responseMessage.metadata)
        } catch (error) {
          logger.error(
            { err: error, chatId: body.id },
            "No se guardó la respuesta"
          )
        }

        const answers = all.filter((item) => item.role === "assistant").length
        finishMemories(isMemoryTurn(answers) ? toTranscript(all) : null)
      },
      onError: (error) => {
        finishMemories(null)
        return toFriendlyError(error)
      }
    })
    await sendUIStream(res, stream)
  }

  /**
   * POST /api/battle — un modelo de la batalla, sin guardar. Aislada a
   * propósito: sin skills, herramientas, proyectos ni memoria (debe ser justa).
   */
  static async battle(req: Request, res: Response) {
    const auth = getAuth(req)
    const body = req.body as BattleBody

    // 1. La clave del proveedor del modelo elegido.
    const key = await getModelCredential(auth, body.model)
    if ("error" in key) throw HttpError.badRequest(key.error)

    /*
     * 2. Responder en streaming. Sin reintentos automáticos: gastarían el cupo
     * gratis y falsearían el tiempo (para eso está Reintentar en la card).
     */
    const speed = createSpeedMeter()
    const cost = createCostMeter(key.source, body.model)
    const result = streamText({
      model: createLanguageModel(key.credential, key.modelId),
      system: buildInstructions(body.instructions ?? "", Boolean(body.webMode)),
      prompt: body.prompt.trim(),
      abortSignal: abortOnClose(res),
      maxRetries: 0,
      onChunk: ({ chunk }) => {
        const writes =
          chunk.type === "text-delta" || chunk.type === "reasoning-delta"
        if (writes) speed.wrote()
      }
    })

    const stream = toUIMessageStream<ToolSet, BattleMessage>({
      stream: result.stream,
      messageMetadata: ({ part }) => {
        if (part.type === "start") return { model: body.model }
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
        if (!isAborted) {
          await recordUsage(auth, body.model, responseMessage.metadata)
        }
      },
      onError: toFriendlyError
    })
    await sendUIStream(res, stream)
  }

  /**
   * POST /api/title — el nombre de una conversación nueva, escrito por el
   * mismo modelo que respondió y en streaming (el sidebar lo va escribiendo).
   * Si falla, se queda el de siempre: el inicio del primer mensaje.
   */
  static async title(req: Request, res: Response) {
    const auth = getAuth(req)
    const { chatId, model } = req.body

    // 1. La conversación.
    const chat = await ChatModel.find(auth, chatId)
    if (!chat) throw HttpError.notFound("No encontramos esta conversación.")

    // 2. La clave del modelo.
    const key = await getModelCredential(auth, model)
    if ("error" in key) throw HttpError.badRequest(key.error)

    // 3. La primera pregunta y su respuesta.
    const messages = await MessageModel.list(auth, chatId)
    const question = messageText(messages.find((item) => item.role === "user"))
    const answer = messageText(
      messages.find((item) => item.role === "assistant")
    )
    if (!question) throw HttpError.badRequest("Sin mensajes.")

    // 4. Escribir el título en streaming y guardarlo al terminar.
    const cost = createCostMeter(key.source, model)
    const result = streamText({
      model: createLanguageModel(key.credential, key.modelId),
      prompt: buildTitlePrompt(question, answer),
      abortSignal: abortOnClose(res),
      maxRetries: 0,
      onStepFinish: ({ providerMetadata }) => cost.addStep(providerMetadata),
      onFinish: async ({ text, totalUsage }) => {
        const title = cleanTitle(text)
        if (title) await ChatModel.rename(auth, chatId, title)
        await recordUsage(auth, model, {
          usage: totalUsage,
          cost: cost.total(totalUsage)
        })
      }
    })
    await sendTextStream(res, toTextStream({ stream: result.stream }))
  }

  /** POST /api/speech — un texto en voz alta (OpenAI o ElevenLabs), mp3 en streaming. */
  static async speech(req: Request, res: Response) {
    const auth = getAuth(req)
    const [provider, voiceId] = String(req.body.voice).split(":")

    // 1. La clave de ese proveedor de voces.
    const credentials = await ProviderKeyModel.list(auth)
    const credential = credentials.find(
      (item) =>
        item.provider === provider &&
        (VOICE_PROVIDERS as readonly string[]).includes(provider)
    )
    if (!credential) {
      throw HttpError.badRequest("Conecta la clave de ese proveedor de voces.")
    }

    // 2. El audio, tal cual llega del proveedor.
    const audio = await synthesize(
      credential,
      voiceId,
      req.body.text,
      abortOnClose(res)
    )
    if (!audio.ok || !audio.body) {
      throw HttpError.badGateway(speechErrorMessage(audio.status))
    }
    await sendBytes(res, audio.body, "audio/mpeg")
  }
}
