import { convertToModelMessages, isStepCount, streamText } from "ai"
import path from "node:path"
import { SITE } from "@/config/site"
import type { ChatMessage, PermissionMode, TurnTrigger } from "@/features/chat"
import {
  answerFacts,
  buildAssistantContext,
  buildTitle,
  hasContent,
  repairArtifactCall
} from "@/features/chat/server"
import { VOICE_THREAD_ID } from "@/features/work"
import {
  createCheckpoint,
  ensureThread,
  getProject,
  isValidId,
  localWorkAvailable,
  readMessages,
  removeLastAnswer,
  rewindMessages,
  saveMessage,
  userDir,
  voiceHistory
} from "@/features/work/server"
import { type Effort } from "@/libs/ai/efforts"
import { messageText, withoutPendingTools } from "@/libs/ai/messages"
import { getModelCredential } from "@/libs/ai/server/credentials"
import { toFriendlyError } from "@/libs/ai/server/friendly-error"
import {
  createCostMeter,
  createLanguageModel,
  reasoningOptions
} from "@/libs/ai/server/language-model"
import { recordUsage } from "@/libs/ai/server/record-usage"
import { createSpeedMeter } from "@/libs/ai/speed"
import { getProfile } from "@/libs/profile"

/*
 * Las conversaciones de Work y la de la voz («Mayo · voz»): como /api/chat,
 * pero todo se guarda en este equipo (work/libs/local-store.ts), nunca en la
 * base de datos, y sin memoria de la cuenta. Solo existe en el escritorio.
 * Hasta 10 min por respuesta: el agente encadena muchas acciones.
 */
export const maxDuration = 600

interface WorkRequest {
  id: string
  message: ChatMessage
  trigger: TurnTrigger
  model: string
  effort?: Effort
  /** Viene del asistente de voz: respuesta corta y en texto plano. */
  voice?: boolean
  /** Viene del escritorio (asistente o «Mayo · voz»): instrucciones de voz del PC. */
  desktop?: boolean
  /** Solo al crear la conversación: su proyecto (obligatorio fuera de la voz). */
  projectId?: string
  /** La carpeta del asistente de voz (en Work manda la del proyecto). */
  workspace?: string | null
  skillId?: string
  tools?: boolean
  permissionMode?: PermissionMode
  edit?: boolean
}

export async function POST(request: Request) {
  // 1. Quién pide y qué pide.
  const profile = await getProfile()
  if (!profile) {
    return new Response("Inicia sesión para chatear.", { status: 401 })
  }
  if (!localWorkAvailable()) {
    return new Response("Work solo existe en May-O Desktop.", { status: 404 })
  }

  const body: WorkRequest = await request.json()
  const { id, message, trigger, model, effort, voice, desktop, edit } = body
  if (!isValidId(id) || !message) {
    return new Response("Conversación no válida.", { status: 400 })
  }

  // 2. La clave del proveedor del modelo elegido.
  const key = await getModelCredential(model)
  if ("error" in key) return new Response(key.error, { status: 400 })
  const { credential, credentials, source, modelId, spendWarning } = key

  // 3. La conversación (se crea con su primer mensaje) y su carpeta.
  const userId = profile.id
  const thread = await ensureThread(userId, {
    id,
    projectId: body.projectId ?? null,
    title: buildTitle(message),
    permissionMode: body.permissionMode === "auto" ? "auto" : "manual"
  })
  const project = thread?.projectId
    ? await getProject(userId, thread.projectId)
    : null
  if (!thread || (id !== VOICE_THREAD_ID && !project)) {
    return new Response("No encontramos esta conversación.", { status: 404 })
  }
  const folder =
    project?.folder ??
    (typeof body.workspace === "string" && body.workspace.trim()
      ? body.workspace.trim().slice(0, 1000)
      : null)

  // 4. La pregunta guardada (o, al regenerar, la última respuesta quitada).
  let versions: NonNullable<ChatMessage["metadata"]>["versions"] = []
  if (trigger === "regenerate-message") {
    const last = await removeLastAnswer(userId, id)
    if (last) {
      const { versions: previous = [], ...facts } = last.metadata ?? {}
      versions = [
        ...previous,
        {
          ...answerFacts(facts),
          parts: last.parts,
          createdAt: facts.createdAt
        }
      ].slice(-SITE.limits.chat.answerVersions)
    }
  } else {
    if (edit) await rewindMessages(userId, id, message.id)
    await saveMessage(userId, id, message)
  }

  const stored = await readMessages(userId, id)
  const messages = id === VOICE_THREAD_ID ? voiceHistory(stored) : stored

  /*
   * 5. Instrucciones y herramientas. Un turno (tu mensaje y lo que el agente
   * hizo por él, permisos incluidos) es un punto de restauración.
   */
  const lastQuestion = messages.findLast((item) => item.role === "user")
  const turnId = (lastQuestion?.id ?? "turno").replace(/[^a-z0-9-]/gi, "-")
  const dir = userDir(userId)
  const { system, tools } = await buildAssistantContext({
    profile,
    chatId: id,
    projectId: null,
    skillId: body.skillId ?? null,
    question: messageText(lastQuestion),
    credentials,
    canUseTools: Boolean(body.tools),
    voice: Boolean(voice),
    desktop: Boolean(desktop),
    work: {
      workspace: folder,
      checkpoint: createCheckpoint(path.join(dir, "checkpoints", id), turnId)
    },
    autoApprove: thread.permissionMode === "auto"
  })

  // 6. Responder en streaming.
  const speed = createSpeedMeter()
  const result = streamText({
    model: createLanguageModel(credential, modelId),
    system,
    // Con las herramientas: las capturas de pantalla del historial se vuelven imagen.
    messages: await convertToModelMessages(withoutPendingTools(messages), {
      tools
    }),
    tools,
    stopWhen: tools ? isStepCount(SITE.ai.maxWorkSteps) : undefined,
    abortSignal: request.signal,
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
    onFinish: async ({ responseMessage }) => {
      if (!hasContent(responseMessage)) return
      await saveMessage(userId, id, responseMessage)
      // Solo cifras (modelo, tokens y costo) para tus límites de gasto: el texto no sale del equipo.
      await recordUsage(model, responseMessage.metadata)
    },
    onError: toFriendlyError
  })
}
