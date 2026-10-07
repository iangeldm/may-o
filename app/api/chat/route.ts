import { convertToModelMessages, isStepCount, streamText } from "ai"
import { SITE } from "@/config/site"
import type { ChatMessage, PermissionMode, TurnTrigger } from "@/features/chat"
import {
  hasContent,
  prepareTurn,
  repairArtifactCall,
  saveMessage,
  toTranscript
} from "@/features/chat/server"
import { scheduleProjectMemory } from "@/features/projects/server"
import { scheduleUserMemory } from "@/features/user/server"
import { type Effort } from "@/libs/ai/efforts"
import { withoutPendingTools } from "@/libs/ai/messages"
import { getModelCredential } from "@/libs/ai/server/credentials"
import { toFriendlyError } from "@/libs/ai/server/friendly-error"
import {
  createCostMeter,
  createLanguageModel,
  reasoningOptions
} from "@/libs/ai/server/language-model"
import { type TranscriptLine, isMemoryTurn } from "@/libs/ai/server/memory"
import { recordUsage } from "@/libs/ai/server/record-usage"
import { createSpeedMeter } from "@/libs/ai/speed"
import { getProfile } from "@/libs/profile"

// Hasta 60 s por respuesta. Next.js exige aquí un número escrito, no `SITE`.
export const maxDuration = 60

/** Lo que manda `use-conversation.ts`: solo el último mensaje (el historial está en la base de datos). */
interface ChatRequest {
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
   * 3. La conversación, la pregunta guardada (o, al regenerar, la última
   * respuesta borrada), el historial y las instrucciones.
   */
  const turn = await prepareTurn({
    profile,
    id,
    message,
    trigger,
    projectId,
    permissionMode,
    skillId,
    edit,
    voice,
    canUseTools: Boolean(canUseTools),
    credentials
  })
  if (!turn) {
    return new Response("No encontramos esta conversación.", { status: 404 })
  }
  const { messages, system, tools, versions } = turn
  const chatProjectId = turn.projectId

  // 4. Responder en streaming.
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
  const speed = createSpeedMeter()

  const result = streamText({
    model: languageModel,
    system,
    messages: await convertToModelMessages(withoutPendingTools(messages)),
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
      if (writes) speed.wrote()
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
        return {
          usage: part.totalUsage,
          cost: cost.total(part.totalUsage),
          ...speed.finish(part.totalUsage.outputTokens ?? 0)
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
