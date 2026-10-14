import { streamText } from "ai"
import { buildTitlePrompt, cleanTitle } from "@/features/chat/server"
import {
  getThread,
  getWorkProfile,
  localWorkAvailable,
  readMessages,
  updateThread
} from "@/features/work/server"
import { messageText } from "@/libs/ai/messages"
import { createCostMeter } from "@/libs/ai/server/language-model"
import { recordUsage } from "@/libs/ai/server/remote-model"
import { resolveWorkModel } from "@/libs/ai/server/work-model"

// Un título tarda segundos. Next.js exige aquí un número escrito, no `SITE`.
export const maxDuration = 30

/** Lo que manda la conversación al terminar su primera respuesta. */
interface TitleRequest {
  chatId: string
  /** El modelo que respondió: el mismo escribe el título. */
  model: string
}

/**
 * Le pone nombre a una conversación nueva de Work con IA, en streaming (el
 * sidebar lo va escribiendo). Las del chat las nombra May-O Server; las de
 * Work viven en este equipo, así que su título se escribe aquí. Si falla, se
 * queda el nombre de siempre: el inicio del primer mensaje.
 */
export async function POST(request: Request) {
  // 1. Quién pide y de qué conversación.
  const profile = await getWorkProfile()
  if (!profile) return new Response("Inicia sesión.", { status: 401 })

  const { chatId, model }: TitleRequest = await request.json()
  const exists = localWorkAvailable() && (await getThread(profile.id, chatId))
  if (!exists) {
    return new Response("No encontramos esta conversación.", { status: 404 })
  }

  // 2. La clave del modelo.
  const key = await resolveWorkModel(model)
  if ("error" in key) return new Response(key.error, { status: 400 })

  // 3. La primera pregunta y su respuesta.
  const messages = await readMessages(profile.id, chatId)
  const question = messageText(messages.find((item) => item.role === "user"))
  const answer = messageText(messages.find((item) => item.role === "assistant"))
  if (!question) return new Response("Sin mensajes.", { status: 400 })

  // 4. Escribir el título en streaming y guardarlo al terminar.
  const cost = createCostMeter(key.source, model)
  const result = streamText({
    model: key.model,
    prompt: buildTitlePrompt(question, answer),
    abortSignal: request.signal,
    maxRetries: 0,
    onStepFinish: ({ providerMetadata }) => cost.addStep(providerMetadata),
    onFinish: async ({ text, totalUsage }) => {
      const title = cleanTitle(text)
      if (title) await updateThread(profile.id, chatId, { title })
      if (!key.direct) {
        await recordUsage(model, {
          usage: totalUsage,
          cost: cost.total(totalUsage)
        })
      }
    }
  })

  return result.toTextStreamResponse()
}
