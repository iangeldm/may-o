"use client"

import { useEffect, useRef, useState } from "react"
import { useChat } from "@ai-sdk/react"
import {
  type ChatTransport,
  DefaultChatTransport,
  type FileUIPart,
  getToolOrDynamicToolName,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls
} from "ai"
import { SITE } from "@/config/site"
import { isDesktopTool, runDesktopTool } from "@/features/assistant"
import { BROWSER_PREFIX } from "@/libs/ai/browser/catalog"
import type { Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"
import { apiHeaders, apiUrl } from "@/libs/api"
import { createBrowserTransport } from "../libs/browser-transport"
import { NEW_CHAT_TITLE, buildTitle } from "../libs/messages"
import type { ChatMessage, PermissionMode, QueuedMessage } from "../types"

interface ConversationOptions {
  chatId: string
  initialMessages: ChatMessage[]
  model: ModelInfo
  effort: Effort
  /** El proyecto de la conversación (solo cuenta al crearla). */
  projectId: string | undefined
  permissionMode: PermissionMode
  /** Otra ruta que responde y otra URL (Work); por defecto, las del chat. */
  route?: { api: string; path: string; body: Record<string, unknown> }
  hasProvider: boolean
  onNeedKey: () => void
  /** La IA terminó de responder (para subir el chat en el sidebar). */
  onFinished: (chatId: string, title: string) => void
  /** Terminó la primera respuesta de una conversación nueva: toca ponerle nombre. */
  onFirstAnswer: (fallbackTitle: string) => void
}

/**
 * Todo lo que hace la conversación. La URL pasa a /chat/<id> con la primera
 * respuesta, no al enviar.
 */
export function useConversation({
  chatId,
  initialMessages,
  model,
  effort,
  projectId,
  permissionMode,
  route,
  hasProvider,
  onNeedKey,
  onFinished,
  onFirstAnswer
}: ConversationOptions) {
  const queue = useMessageQueue()
  /*
   * La skill del último mensaje: la respuesta que sigue tras aprobar una
   * herramienta (reenvío automático) también la necesita.
   */
  const [skillId, setSkillId] = useState<string>()
  const named = useRef(false)

  const transport = useChatTransport(route?.api ?? SITE.routes.api.chat, {
    model: model.id,
    effort: model.reasoning ? effort : undefined,
    projectId,
    skillId,
    tools: model.tools,
    permissionMode,
    ...route?.body
  })

  const chat = useChat<ChatMessage>({
    id: chatId,
    messages: initialMessages,
    transport,
    // Redibuja como mucho cada 50 ms: en cada letra, una respuesta larga congela la página.
    throttle: SITE.ai.streamThrottleMs,
    // Al responder todos los permisos (o tras una acción del PC), la respuesta sigue sola.
    sendAutomaticallyWhen: (options) =>
      lastAssistantMessageIsCompleteWithApprovalResponses(options) ||
      (endsWithDesktopTool(options.messages) &&
        lastAssistantMessageIsCompleteWithToolCalls(options)),
    // Las acciones del escritorio (pc_*) las ejecuta Electron, no el servidor.
    onToolCall: async ({ toolCall }) => {
      if (!isDesktopTool(toolCall.toolName)) return
      const result = await runDesktopTool(toolCall.toolName, toolCall.input)
      const base = {
        tool: toolCall.toolName as never,
        toolCallId: toolCall.toolCallId
      }
      void chat.addToolOutput(
        result.ok
          ? { ...base, output: result.output as never }
          : { ...base, state: "output-error", errorText: result.error }
      )
    },
    onFinish: ({ messages, isAbort, isError }) => {
      const url = `${route?.path ?? SITE.routes.chat}/${chatId}`
      if (!isError && window.location.pathname !== url) {
        window.history.replaceState(null, "", url)
      }
      // Una conversación nueva recibe su nombre de la IA (una sola vez).
      const firstAnswer =
        !isError &&
        initialMessages.length === 0 &&
        messages.filter((item) => item.role === "assistant").length === 1
      onFinished(chatId, firstAnswer ? NEW_CHAT_TITLE : buildTitle(messages[0]))
      if (firstAnswer && !named.current) {
        named.current = true
        onFirstAnswer(buildTitle(messages[0]))
      }

      // Si la respuesta espera un permiso, la cola espera a que respondas.
      if (isAbort || isError || awaitsApproval(messages.at(-1))) return
      const next = queue.takeNext()
      if (next) sendNow(next.text, next.files, next.skillId)
    }
  })

  const isBusy = chat.status === "submitted" || chat.status === "streaming"

  function sendNow(text: string, files: FileUIPart[], skill?: string) {
    setSkillId(skill)
    chat.sendMessage(
      { text, files, metadata: { createdAt: new Date().toISOString() } },
      { body: { skillId: skill } }
    )
  }

  // Envía un mensaje, o lo pone en la cola si la IA está respondiendo.
  function send(text: string, files: FileUIPart[] = [], skill?: string) {
    if (!hasProvider) return onNeedKey()
    if (isBusy) return queue.add(text, files, skill)
    sendNow(text, files, skill)
  }

  // Lo que se dijo en la llamada: corta la respuesta que esté sonando.
  async function sendFromCall(text: string) {
    if (isBusy) await chat.stop()
    setSkillId(undefined)
    chat.sendMessage(
      { text, metadata: { createdAt: new Date().toISOString() } },
      { body: { ...voiceRequest(model.reasoning), skillId: undefined } }
    )
  }

  /** Cambia tu mensaje y responde de nuevo desde ahí (lo que venía después se borra). */
  function edit(messageId: string, text: string) {
    if (!hasProvider) return onNeedKey()
    if (isBusy) return
    // Los adjuntos se conservan: el servidor usa los que guardó.
    const files =
      chat.messages
        .find((message) => message.id === messageId)
        ?.parts.filter((part) => part.type === "file") ?? []
    setSkillId(undefined)
    chat.sendMessage(
      {
        text,
        files,
        messageId,
        metadata: { createdAt: new Date().toISOString() }
      },
      { body: { skillId: undefined, edit: true } }
    )
  }

  /** Otra respuesta a la última pregunta; con `other`, la escribe ese modelo. */
  function regenerate(other?: ModelInfo) {
    chat.regenerate(
      other && {
        body: {
          model: other.id,
          effort: other.reasoning ? effort : undefined,
          tools: other.tools
        }
      }
    )
  }

  function answerApproval(approvalId: string, approved: boolean) {
    chat.addToolApprovalResponse({ id: approvalId, approved })
  }

  return {
    messages: chat.messages,
    status: chat.status,
    error: chat.error,
    isBusy,
    queue,
    send,
    sendFromCall,
    stop: chat.stop,
    edit,
    regenerate,
    answerApproval
  }
}

/** La respuesta quedó esperando que permitas (o no) una herramienta. */
function awaitsApproval(message: ChatMessage | undefined) {
  return Boolean(
    message?.parts.some(
      (part) => isToolUIPart(part) && part.state === "approval-requested"
    )
  )
}

/** Cola de mensajes escritos mientras la IA responde. */
function useMessageQueue() {
  const [queue, setQueue] = useState<QueuedMessage[]>([])

  function add(text: string, files: FileUIPart[], skillId?: string) {
    setQueue([...queue, { id: crypto.randomUUID(), text, files, skillId }])
  }

  function remove(id: string) {
    setQueue(queue.filter((item) => item.id !== id))
  }

  function takeNext(): QueuedMessage | undefined {
    const [next, ...rest] = queue
    if (next) setQueue(rest)
    return next
  }

  return { queue, add, remove, takeNext }
}

/** Un transporte por conversación que siempre manda el `body` actual. */
function useChatTransport(api: string, body: Record<string, unknown>) {
  const [chat] = useState(() => createChatTransport(api))

  useEffect(() => {
    chat.setBody(body)
  })

  return chat.transport
}

/**
 * Solo manda el último mensaje (el historial está en el servidor) y lleva el
 * `body` también al reenviar tras aprobar una herramienta, que no pasa por
 * `sendMessage`. Con un modelo del navegador, la respuesta se escribe aquí
 * (se decide en cada envío: regenerar puede usar otro modelo).
 */
function createChatTransport(api: string) {
  let body: Record<string, unknown> = {}

  // El chat puede ir a May-O Server; Work (/api/work) siempre es local.
  const remote = api === SITE.routes.api.chat
  const server = new DefaultChatTransport<ChatMessage>({
    api: remote ? apiUrl(api) : api,
    headers: remote ? apiHeaders : undefined,
    body: () => body,
    prepareSendMessagesRequest: ({ id, messages, trigger, body }) => ({
      body: { id, message: messages.at(-1), trigger, ...body }
    })
  })
  const browser = createBrowserTransport(() => body)

  const transport: ChatTransport<ChatMessage> = {
    sendMessages: (options) => {
      const { model } = { ...body, ...options.body } as { model?: string }
      const inBrowser = String(model).startsWith(BROWSER_PREFIX)
      return (inBrowser ? browser : server).sendMessages(options)
    },
    reconnectToStream: (options) => server.reconnectToStream(options)
  }

  return {
    transport,
    setBody: (next: Record<string, unknown>) => {
      body = next
    }
  }
}

/** Lo que agrega el modo voz a cada mensaje: `voice` (respuesta hablada) y esfuerzo bajo (más rápido). */
function voiceRequest(reasoning: boolean) {
  return { voice: true, effort: reasoning ? ("low" as const) : undefined }
}

/**
 * El último paso de la respuesta pidió una acción del escritorio (pc_*): al
 * tener su resultado, la respuesta sigue. Las del servidor ya siguen solas.
 */
function endsWithDesktopTool(messages: ChatMessage[]): boolean {
  const last = messages.at(-1)
  if (last?.role !== "assistant") return false
  const step = last.parts.slice(
    last.parts.findLastIndex((part) => part.type === "step-start") + 1
  )
  return step.some(
    (part) =>
      isToolUIPart(part) && isDesktopTool(getToolOrDynamicToolName(part))
  )
}
