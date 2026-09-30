import { convertToModelMessages, isStepCount, streamText } from "ai"
import { SITE } from "@/config/site"
import type {
  AnswerVersion,
  ChatMessage,
  PermissionMode
} from "@/features/chat"
import {
  buildAssistantContext,
  buildTitle,
  createChat,
  deleteLastAnswer,
  getChat,
  getMessages,
  hasContent,
  repairArtifactCall,
  rewindChat,
  saveMessage,
  uploadAttachments
} from "@/features/chat/server"
import { scheduleProjectMemory } from "@/features/projects/server"
import { scheduleUserMemory } from "@/features/user/server"
import { type Effort } from "@/libs/ai/efforts"
import { messageText } from "@/libs/ai/messages"
import { getModelCredential } from "@/libs/ai/server/credentials"
import { toFriendlyError } from "@/libs/ai/server/friendly-error"
import {
  createCostMeter,
  createLanguageModel,
  reasoningOptions
} from "@/libs/ai/server/language-model"
import { type TranscriptLine, isMemoryTurn } from "@/libs/ai/server/memory"
import { recordUsage } from "@/libs/ai/server/record-usage"
import { tokensPerSecond } from "@/libs/ai/speed"
import { getProfile } from "@/libs/profile"

// Hasta 60 s por respuesta. Next.js exige aquí un número escrito, no `SITE`.
export const maxDuration = 60

/** Lo que manda `conversation.tsx`: solo el último mensaje (el historial está en la base de datos). */
interface ChatRequest {
  id: string
  message: ChatMessage
  trigger: "submit-message" | "regenerate-message"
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

/** Responde un mensaje en streaming. OpenRouter informa su costo real; los demás se estiman. */
export async function POST(request: Request) {
  // 1. Quién pide y qué pide.
  const profile = await getProfile()
  if (!profile) {
    return new Response("Inicia sesión para chatear.", { status: 401 })
  }

  const {
    id,
    message,
    trigger,
    model,
    effort,
    voice,
    projectId,
    skillId,
    tools: canUseTools,
    permissionMode,
    edit
  }: ChatRequest = await request.json()

  // 2. La clave del proveedor del modelo elegido.
  const key = await getModelCredential(model)
  if ("error" in key) return new Response(key.error, { status: 400 })
  const { credential, credentials, source, modelId, spendWarning } = key

  /*
   * 3. La conversación (y su proyecto). El proyecto lo decide la conversación
   * guardada; `projectId` solo cuenta al crearla.
   */
  const chat = await getChat(id)
  const chatProjectId = chat ? (chat.project?.id ?? null) : (projectId ?? null)
  const mode = chat ? chat.permissionMode : (permissionMode ?? "manual")
  if (!chat) {
    const created = await createChat(
      id,
      buildTitle(message),
      chatProjectId,
      mode
    )
    if (!created) {
      return new Response("No encontramos esta conversación.", { status: 404 })
    }
  }

  /*
   * 4. Guardar la pregunta (o, al regenerar, borrar la última respuesta). Al
   * editarla, se borra desde ella en adelante y se guarda con sus adjuntos de
   * siempre (el navegador solo tiene enlaces firmados que vencen).
   */
  let versions: AnswerVersion[] = []
  if (trigger === "regenerate-message") {
    versions = await deleteLastAnswer(id)
  } else {
    const storedFiles = edit ? await rewindChat(id, message.id) : []
    const question = storedFiles.length
      ? {
          ...message,
          parts: [
            ...storedFiles,
            ...message.parts.filter((part) => part.type !== "file")
          ]
        }
      : message
    await saveMessage(id, await uploadAttachments(profile.id, id, question))
  }

  // 5. Historial, instrucciones y herramientas.
  const messages = await getMessages(id)

  const { system, tools } = await buildAssistantContext({
    profile,
    chatId: id,
    projectId: chatProjectId,
    skillId: skillId ?? null,
    question: messageText(messages.findLast((item) => item.role === "user")),
    credentials,
    canUseTools: Boolean(canUseTools),
    voice: Boolean(voice),
    autoApprove: mode === "auto"
  })

  // 6. Responder en streaming.
  const languageModel = createLanguageModel(credential, modelId)
  /*
   * Las memorias (la del proyecto y la de la persona) se actualizan después de
   * responder; no al seguir tras un permiso: esa respuesta ya contó.
   */
  const asked = message.role === "user"
  const memories = [
    asked && chatProjectId
      ? scheduleProjectMemory(chatProjectId, languageModel, request.signal)
      : null,
    asked && profile.memoryEnabled
      ? scheduleUserMemory(languageModel, request.signal)
      : null
  ].filter((memory) => memory !== null)
  const finishMemories = (transcript: TranscriptLine[] | null) =>
    memories.forEach((memory) => memory.finish(transcript))

  // Para las cifras bajo la respuesta: cuándo empezó a escribir y la velocidad.
  const startedAt = Date.now()
  let firstTokenAt: number | null = null

  const result = streamText({
    model: languageModel,
    system,
    messages: await convertToModelMessages(messages),
    tools,
    // Con herramientas, varios pasos: llamar, leer el resultado y seguir.
    stopWhen: tools ? isStepCount(SITE.ai.maxToolSteps) : undefined,
    abortSignal: request.signal,
    // Una llamada rota a `artifact` se repara en vez de cortar la respuesta.
    experimental_repairToolCall: repairArtifactCall,
    providerOptions: effort ? reasoningOptions(source, effort) : undefined,
    onChunk: ({ chunk }) => {
      const writes =
        chunk.type === "text-delta" ||
        chunk.type === "reasoning-delta" ||
        chunk.type === "tool-input-delta"
      if (writes && firstTokenAt === null) firstTokenAt = Date.now()
    }
  })

  const cost = createCostMeter(source, model)

  return result.toUIMessageStreamResponse({
    originalMessages: messages,
    generateMessageId: () => crypto.randomUUID(),
    messageMetadata: ({ part }) => {
      if (part.type === "start") {
        // Al regenerar, la respuesta nueva guarda las anteriores ("‹ 2/2 ›").
        return {
          model,
          createdAt: new Date().toISOString(),
          ...(versions.length > 0 && { versions }),
          ...(spendWarning && { spendWarning })
        }
      }
      if (part.type === "finish-step") cost.addStep(part.providerMetadata)
      if (part.type === "finish") {
        const finishedAt = Date.now()
        return {
          usage: part.totalUsage,
          cost: cost.total(part.totalUsage),
          firstTokenMs: firstTokenAt === null ? null : firstTokenAt - startedAt,
          durationMs: finishedAt - startedAt,
          tokensPerSecond: tokensPerSecond({
            firstTokenAt,
            finishedAt,
            outputTokens: part.totalUsage.outputTokens ?? 0
          })
        }
      }
    },
    sendSources: true,
    onFinish: async ({ messages: all, responseMessage }) => {
      // Se guarda si tiene texto o herramientas (p. ej. una esperando permiso).
      if (!hasContent(responseMessage)) return finishMemories(null)
      await saveMessage(id, responseMessage)
      await recordUsage(model, responseMessage.metadata)

      const answers = all.filter((item) => item.role === "assistant").length
      finishMemories(isMemoryTurn(answers) ? toTranscript(all) : null)
    },
    onError: (error) => {
      finishMemories(null)
      return toFriendlyError(error)
    }
  })
}

/** La conversación en texto plano, para la memoria del proyecto. */
function toTranscript(messages: ChatMessage[]) {
  return messages
    .filter((item) => item.role === "user" || item.role === "assistant")
    .map((item) => ({
      role: item.role as "user" | "assistant",
      text: messageText(item)
    }))
}
