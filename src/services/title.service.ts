import { streamText, toTextStream } from "ai"
import { createCostMeter, createLanguageModel } from "@/libs/ai/language-model"
import { messageText } from "@/libs/ai/messages"
import { cleanTitle } from "@/libs/chat/messages"
import { buildTitlePrompt } from "@/libs/chat/title-prompt"
import { HttpError } from "@/libs/errors/http-error"
import { ChatModel } from "@/models/chat.model"
import { MessageModel } from "@/models/message.model"
import { BaseService } from "./base.service"
import { CredentialService } from "./credential.service"
import { UsageService } from "./usage.service"

export interface TitleInput {
  chatId: string
  /** El modelo que respondió: el mismo escribe el título. */
  model: string
}

/**
 * Le pone nombre a una conversación nueva con IA, en streaming (el sidebar lo
 * va escribiendo). Si falla, se queda el nombre de siempre: el inicio del
 * primer mensaje. Las conversaciones de Work son locales: su título sigue en
 * el Next del escritorio.
 */
export class TitleService extends BaseService {
  async write(
    input: TitleInput,
    signal: AbortSignal
  ): Promise<ReadableStream<string>> {
    // 1. La conversación.
    const chats = this.model(ChatModel)
    const chat = await chats.find(input.chatId)
    if (!chat) throw HttpError.notFound("No encontramos esta conversación.")

    // 2. La clave del modelo.
    const key = await new CredentialService(this.auth).forModel(input.model)
    if ("error" in key) throw HttpError.badRequest(key.error)

    // 3. La primera pregunta y su respuesta.
    const messages = await this.model(MessageModel).list(input.chatId)
    const question = messageText(messages.find((item) => item.role === "user"))
    const answer = messageText(
      messages.find((item) => item.role === "assistant")
    )
    if (!question) throw HttpError.badRequest("Sin mensajes.")

    // 4. Escribir el título en streaming y guardarlo al terminar.
    const cost = createCostMeter(key.source, input.model)
    const usage = new UsageService(this.auth)
    const result = streamText({
      model: createLanguageModel(key.credential, key.modelId),
      prompt: buildTitlePrompt(question, answer),
      abortSignal: signal,
      maxRetries: 0,
      onStepFinish: ({ providerMetadata }) => cost.addStep(providerMetadata),
      onFinish: async ({ text, totalUsage }) => {
        const title = cleanTitle(text)
        if (title) await chats.rename(input.chatId, title)
        await usage.record(input.model, {
          usage: totalUsage,
          cost: cost.total(totalUsage)
        })
      }
    })

    return toTextStream({ stream: result.stream })
  }
}
