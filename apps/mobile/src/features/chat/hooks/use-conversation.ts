import { useEffect, useRef, useState } from "react"
import { useChat } from "@ai-sdk/react"
import {
  DefaultChatTransport,
  type FileUIPart,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses
} from "ai"
import { SITE } from "@/config/site"
import type { Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"
import { apiFetch, apiUrl } from "@/libs/api"
import { NEW_CHAT_TITLE, buildTitle } from "../libs/messages"
import type { ChatMessage, PermissionMode, QueuedMessage } from "../types"

/*
 * Port de may-o/src/features/chat/hooks/use-conversation.ts. Cambia: el
 * transporte va a la web con el token (no hay modelos del navegador) y no hay
 * URL que reemplazar (`onSettled` avisa para navegar).
 */

interface ConversationOptions {
  chatId: string
  initialMessages: ChatMessage[]
  model: ModelInfo
  effort: Effort
  /** El proyecto de la conversación (solo cuenta al crearla). */
  projectId: string | undefined
  permissionMode: PermissionMode
  hasProvider: boolean
  onNeedKey: () => void
  /** La IA terminó de responder (para subir el chat en el sidebar). */
  onFinished: (chatId: string, title: string) => void
  /** Terminó la primera respuesta de una conversación nueva: toca ponerle nombre. */
  onFirstAnswer: (fallbackTitle: string) => void
}

export function useConversation({
  chatId,
  initialMessages,
  model,
  effort,
  projectId,
  permissionMode,
  hasProvider,
  onNeedKey,
  onFinished,
  onFirstAnswer
}: ConversationOptions) {
  const queue = useMessageQueue()
  const [skillId, setSkillId] = useState<string>()
  const named = useRef(false)

  const transport = useChatTransport({
    model: model.id,
    effort: model.reasoning ? effort : undefined,
    projectId,
    skillId,
    tools: model.tools,
    permissionMode
  })

  const chat = useChat<ChatMessage>({
    id: chatId,
    messages: initialMessages,
    transport,
    // Redibuja como mucho cada 50 ms: en cada letra, una respuesta larga se traba.
    throttle: SITE.ai.streamThrottleMs,
    // Al responder todos los permisos, la respuesta sigue sola.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: ({ messages, isAbort, isError }) => {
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
      {
        body: {
          voice: true,
          effort: model.reasoning ? "low" : undefined,
          skillId: undefined
        }
      }
    )
  }

  /** Cambia tu mensaje y responde de nuevo desde ahí (lo que venía después se borra). */
  function edit(messageId: string, text: string) {
    if (!hasProvider) return onNeedKey()
    if (isBusy) return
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
function useChatTransport(body: Record<string, unknown>) {
  const [chat] = useState(createChatTransport)

  useEffect(() => {
    chat.setBody(body)
  })

  return chat.transport
}

/**
 * Solo manda el último mensaje (el historial está en el servidor) y lleva el
 * `body` también al reenviar tras aprobar una herramienta. Va a la web con
 * `apiFetch` (el token de la sesión y la respuesta en streaming).
 */
function createChatTransport() {
  let body: Record<string, unknown> = {}

  const transport = new DefaultChatTransport<ChatMessage>({
    api: apiUrl(SITE.routes.api.chat),
    fetch: apiFetch,
    body: () => body,
    prepareSendMessagesRequest: ({ id, messages, trigger, body }) => ({
      body: { id, message: messages.at(-1), trigger, ...body }
    })
  })

  return {
    transport,
    setBody: (next: Record<string, unknown>) => {
      body = next
    }
  }
}
