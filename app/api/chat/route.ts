import { convertToModelMessages, streamText } from "ai"
import { createChat } from "@/features/chat/actions/create-chat"
import { deleteLastAnswer } from "@/features/chat/actions/delete-last-answer"
import { getChat } from "@/features/chat/actions/get-chat"
import { getMessages } from "@/features/chat/actions/get-messages"
import { recordUsage } from "@/features/chat/actions/record-usage"
import { saveMessage } from "@/features/chat/actions/save-message"
import { uploadAttachments } from "@/features/chat/libs/attachments"
import { toFriendlyError } from "@/features/chat/libs/friendly-error"
import {
  createLanguageModel,
  estimateCost,
  reasoningOptions
} from "@/features/chat/libs/language-model"
import { buildTitle, messageText } from "@/features/chat/libs/messages"
import { buildSystemPrompt } from "@/features/chat/libs/system-prompt"
import type { ChatMessage } from "@/features/chat/types"
import {
  type Effort,
  availableProviders,
  findProvider,
  parseModelId
} from "@/features/user"
import { getProfile } from "@/features/user/actions/get-profile"
import { getProviderCredentials } from "@/features/user/libs/provider-credentials"
import { VOICE_PROMPT } from "@/features/voice/libs/voice-prompt"

// Hasta 60 s por respuesta. Next.js exige aquí un número escrito, no `SITE`.
export const maxDuration = 60

/** Lo que manda `conversation.tsx`: solo el último mensaje (el historial está en la base de datos). */
interface ChatRequest {
  id: string
  message: ChatMessage
  trigger: "submit-message" | "regenerate-message"
  /** "<proveedor>:<modelo>", p. ej. "openai:gpt-5". */
  model: string
  /** Solo en modelos que razonan. */
  effort?: Effort
  /** Viene del modo voz: respuesta corta y en texto plano. */
  voice?: boolean
}

/**
 * Responde un mensaje en streaming. Pasos: sesión → clave del proveedor →
 * crear el chat si es nuevo → guardar la pregunta (o, al regenerar, borrar
 * la última respuesta) → historial → modelo → al terminar, guardar la
 * respuesta y su uso. OpenRouter informa su costo real; los demás se estiman.
 */
export async function POST(request: Request) {
  const profile = await getProfile()
  if (!profile) {
    return new Response("Inicia sesión para chatear.", { status: 401 })
  }

  const { id, message, trigger, model, effort, voice }: ChatRequest =
    await request.json()

  const { source, modelId } = parseModelId(model)
  const credentials = await getProviderCredentials()
  const credential = credentials.find((item) => item.provider === source)
  const allowed = availableProviders().some((item) => item.id === source)
  if (!credential || !allowed) {
    const name = findProvider(source)?.name ?? "ese proveedor"
    return new Response(
      `Conecta tu clave de ${name} en Configuración → Proveedores.`,
      { status: 400 }
    )
  }

  const chat = await getChat(id)
  if (!chat) {
    const created = await createChat(id, buildTitle(message))
    if (!created) {
      return new Response("No encontramos esta conversación.", { status: 404 })
    }
  }

  if (trigger === "regenerate-message") {
    await deleteLastAnswer(id)
  } else {
    await saveMessage(id, await uploadAttachments(profile.id, id, message))
  }

  const messages = await getMessages(id)

  const result = streamText({
    model: createLanguageModel(credential, modelId),
    system: voice
      ? `${buildSystemPrompt(profile)}\n\n${VOICE_PROMPT}`
      : buildSystemPrompt(profile),
    messages: await convertToModelMessages(messages),
    providerOptions: effort ? reasoningOptions(source, effort) : undefined
  })

  let openRouterCost: number | undefined

  return result.toUIMessageStreamResponse({
    originalMessages: messages,
    generateMessageId: () => crypto.randomUUID(),
    messageMetadata: ({ part }) => {
      if (part.type === "start") return { model }
      if (part.type === "finish-step") {
        const usage = part.providerMetadata?.openrouter?.usage as
          { cost?: number } | undefined
        if (typeof usage?.cost === "number") {
          openRouterCost = (openRouterCost ?? 0) + usage.cost
        }
      }
      if (part.type === "finish") {
        return {
          usage: part.totalUsage,
          cost:
            source === "openrouter"
              ? (openRouterCost ?? 0)
              : estimateCost(model, part.totalUsage)
        }
      }
    },
    sendSources: true,
    onFinish: async ({ responseMessage }) => {
      if (!messageText(responseMessage).trim()) return
      await saveMessage(id, responseMessage)
      await recordUsage(model, responseMessage.metadata)
    },
    onError: toFriendlyError
  })
}
