"use client"

import { useState } from "react"
import { useChat } from "@ai-sdk/react"
import {
  type FileUIPart,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses
} from "ai"
import { SITE } from "@/config/site"
import type { Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"
import { buildTitle } from "../libs/messages"
import { voiceRequest } from "../libs/voice-request"
import type { ChatMessage } from "../types"
import { useChatTransport } from "./use-chat-transport"
import { useMessageQueue } from "./use-message-queue"

interface ConversationOptions {
  chatId: string
  initialMessages: ChatMessage[]
  model: ModelInfo
  effort: Effort
  /** El proyecto de la conversación (solo cuenta al crearla). */
  projectId: string | undefined
  hasProvider: boolean
  onNeedKey: () => void
  /** La IA terminó de responder (para subir el chat en el sidebar). */
  onFinished: (chatId: string, title: string) => void
}

/**
 * Todo lo que hace la conversación: enviar (o poner en la cola si la IA
 * está respondiendo), enviar desde la llamada, regenerar, detener y
 * responder permisos. La URL pasa a /chat/<id> cuando llega la primera
 * respuesta, no al enviar.
 */
export function useConversation({
  chatId,
  initialMessages,
  model,
  effort,
  projectId,
  hasProvider,
  onNeedKey,
  onFinished
}: ConversationOptions) {
  const queue = useMessageQueue()
  // La skill del último mensaje: la respuesta que sigue tras aprobar una
  // herramienta (reenvío automático) también la necesita.
  const [skillId, setSkillId] = useState<string>()

  const transport = useChatTransport({
    model: model.id,
    effort: model.reasoning ? effort : undefined,
    projectId,
    skillId,
    tools: model.tools
  })

  const chat = useChat<ChatMessage>({
    id: chatId,
    messages: initialMessages,
    transport,
    // Al responder todos los permisos, la respuesta sigue sola.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: ({ messages, isAbort, isError }) => {
      const url = `${SITE.routes.chat}/${chatId}`
      if (!isError && window.location.pathname !== url) {
        window.history.replaceState(null, "", url)
      }
      onFinished(chatId, buildTitle(messages[0]))

      // Si la respuesta espera un permiso, la cola espera a que respondas.
      if (isAbort || isError || awaitsApproval(messages.at(-1))) return
      const next = queue.takeNext()
      if (next) sendNow(next.text, next.files, next.skillId)
    }
  })

  const isBusy = chat.status === "submitted" || chat.status === "streaming"

  function sendNow(text: string, files: FileUIPart[], skill?: string) {
    setSkillId(skill)
    chat.sendMessage({ text, files }, { body: { skillId: skill } })
  }

  /** Envía un mensaje, o lo pone en la cola si la IA está respondiendo. */
  function send(text: string, files: FileUIPart[] = [], skill?: string) {
    if (!hasProvider) return onNeedKey()
    if (isBusy) return queue.add(text, files, skill)
    sendNow(text, files, skill)
  }

  /** Lo que se dijo en la llamada: corta la respuesta que esté sonando. */
  async function sendFromCall(text: string) {
    if (isBusy) await chat.stop()
    setSkillId(undefined)
    chat.sendMessage(
      { text },
      { body: { ...voiceRequest(model.reasoning), skillId: undefined } }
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
    regenerate: () => chat.regenerate(),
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
