import { useState } from "react"
import { useChat } from "@ai-sdk/react"
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses
} from "ai"
import { fetch as expoFetch } from "expo/fetch"
import { SITE } from "@/config/site"
import type { ChatMessage } from "@/features/chat/types"
import { remoteErrorOf, stopRemoteThread } from "../api/remote"
import { readRemote } from "../libs/remote-instance"
import { toRemoteTurn } from "../libs/remote-message"

/*
 * Una conversación con el agente de tu servidor: `useChat` habla directo con
 * `mayo serve` (POST /v1/threads/:id/messages, el mismo stream de mensajes de
 * UI del AI SDK). Al responder un permiso, la respuesta sigue sola.
 */

export function useRemoteChat(
  threadId: string,
  initialMessages: ChatMessage[]
) {
  const [transport] = useState(createRemoteTransport)

  const chat = useChat<ChatMessage>({
    id: threadId,
    messages: initialMessages,
    transport,
    throttle: SITE.ai.streamThrottleMs,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses
  })

  const busy = chat.status === "submitted" || chat.status === "streaming"

  return {
    messages: chat.messages,
    status: chat.status,
    error: chat.error,
    busy,
    send: (text: string) =>
      chat.sendMessage({
        text,
        metadata: { createdAt: new Date().toISOString() }
      }),
    /** Corta aquí y allá (si el teléfono solo se va, el servidor sigue). */
    stop: async () => {
      await chat.stop()
      await stopRemoteThread(threadId)
    },
    answerApproval: (approvalId: string, approved: boolean) =>
      chat.addToolApprovalResponse({ id: approvalId, approved })
  }
}

function createRemoteTransport() {
  return new DefaultChatTransport<ChatMessage>({
    api: "/v1",
    // Expo entrega la respuesta en streaming; un error del servidor llega como texto.
    fetch: (async (input, init) => {
      const response = (await expoFetch(
        input as string,
        init as Parameters<typeof expoFetch>[1]
      )) as unknown as Response
      if (response.ok) return response
      return new Response(await remoteErrorOf(response), {
        status: response.status
      })
    }) as typeof globalThis.fetch,
    prepareSendMessagesRequest: async ({ id, messages, trigger }) => {
      const remote = await readRemote()
      if (!remote) throw new Error("Agrega tu servidor en Configuración.")
      const turn = toRemoteTurn(messages.at(-1)!, { trigger })
      if ("error" in turn) throw new Error(turn.error)
      return {
        api: `${remote.url}/v1/threads/${encodeURIComponent(id)}/messages`,
        headers: { Authorization: `Bearer ${remote.token}` },
        body: turn.body
      }
    }
  })
}
