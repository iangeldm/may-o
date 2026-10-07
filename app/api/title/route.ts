import { streamText } from "ai"
import {
  buildTitlePrompt,
  cleanTitle,
  getChat,
  getMessages,
  renameChat
} from "@/features/chat/server"
import {
  getThread,
  localWorkAvailable,
  readMessages,
  updateThread
} from "@/features/work/server"
import { messageText } from "@/libs/ai/messages"
import { getModelCredential } from "@/libs/ai/server/credentials"
import {
  createCostMeter,
  createLanguageModel
} from "@/libs/ai/server/language-model"
import { recordUsage } from "@/libs/ai/server/record-usage"
import { getProfile } from "@/libs/profile"

// Un título tarda segundos. Next.js exige aquí un número escrito, no `SITE`.
export const maxDuration = 30

/** Lo que manda la conversación al terminar su primera respuesta. */
interface TitleRequest {
  chatId: string
  /** El modelo que respondió: el mismo escribe el título. */
  model: string
  /** Una conversación de Work (guardada en el equipo, no en la base de datos). */
  local?: boolean
}

/**
 * Le pone nombre a una conversación nueva con IA, en streaming (el sidebar lo
 * va escribiendo). Si falla, se queda el nombre de siempre: el inicio del
 * primer mensaje.
 */
export async function POST(request: Request) {
  // 1. Quién pide y de qué conversación.
  const profile = await getProfile()
  if (!profile) return new Response("Inicia sesión.", { status: 401 })

  const { chatId, model, local }: TitleRequest = await request.json()
  const inWork = Boolean(local) && localWorkAvailable()
  const exists = inWork
    ? await getThread(profile.id, chatId)
    : await getChat(chatId)
  if (!exists) {
    return new Response("No encontramos esta conversación.", { status: 404 })
  }

  // 2. La clave del modelo.
  const key = await getModelCredential(model)
  if ("error" in key) return new Response(key.error, { status: 400 })

  // 3. La primera pregunta y su respuesta.
  const messages = inWork
    ? await readMessages(profile.id, chatId)
    : await getMessages(chatId)
  const question = messageText(messages.find((item) => item.role === "user"))
  const answer = messageText(messages.find((item) => item.role === "assistant"))
  if (!question) return new Response("Sin mensajes.", { status: 400 })

  // 4. Escribir el título en streaming y guardarlo al terminar.
  const cost = createCostMeter(key.source, model)
  const result = streamText({
    model: createLanguageModel(key.credential, key.modelId),
    prompt: buildTitlePrompt(question, answer),
    abortSignal: request.signal,
    maxRetries: 0,
    onStepFinish: ({ providerMetadata }) => cost.addStep(providerMetadata),
    onFinish: async ({ text, totalUsage }) => {
      const title = cleanTitle(text)
      if (title && inWork) await updateThread(profile.id, chatId, { title })
      else if (title) await renameChat(chatId, title)
      await recordUsage(model, {
        usage: totalUsage,
        cost: cost.total(totalUsage)
      })
    }
  })

  return result.toTextStreamResponse()
}
