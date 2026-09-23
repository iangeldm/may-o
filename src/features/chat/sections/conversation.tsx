"use client"

import { useState } from "react"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport, type FileUIPart } from "ai"
import { SITE } from "@/config/site"
import type { Effort } from "@/features/user"
import {
  ReadAloudBar,
  VoiceCall,
  useReadAloud,
  voiceRequest
} from "@/features/voice"
import { ChatForm } from "../components/composer/chat-form"
import { EmptyState } from "../components/empty-state"
import { ConversationHeader } from "../components/header/conversation-header"
import { MessageList } from "../components/messages/message-list"
import { useMessageQueue } from "../hooks/use-message-queue"
import { buildTitle, messageText } from "../libs/messages"
import { DEFAULT_MODEL, type ModelInfo } from "../libs/models"
import type { ChatMessage } from "../types"

/** Solo manda el último mensaje: el historial lo tiene el servidor. */
const transport = new DefaultChatTransport({
  api: SITE.routes.api.chat,
  prepareSendMessagesRequest: ({ id, messages, trigger, body }) => ({
    body: { id, message: messages.at(-1), trigger, ...body }
  })
})

interface ConversationProps {
  chatId: string
  initialMessages: ChatMessage[]
  models: ModelInfo[]
  failedProviders: string[]
  modelId: string
  onModelChange: (modelId: string) => void
  effort: Effort
  onEffortChange: (effort: Effort) => void
  hasProvider: boolean
  onNeedKey: () => void
  /** La IA terminó de responder (para subir el chat en el sidebar). */
  onFinished: (chatId: string, title: string) => void
  onOpenSidebar: () => void
  onNewChat: () => void
  /** `undefined` mientras la conversación no existe. */
  title?: string
  /** Devuelven el error, si hubo. */
  onRename: (title: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
}

/**
 * La conversación abierta: mensajes, cola y cuadro de texto (o la llamada).
 * La URL pasa a /chat/<id> cuando llega la primera respuesta, no al enviar.
 */
export function Conversation({
  chatId,
  initialMessages,
  models,
  failedProviders,
  modelId,
  onModelChange,
  effort,
  onEffortChange,
  hasProvider,
  onNeedKey,
  onFinished,
  onOpenSidebar,
  onNewChat,
  title,
  onRename,
  onDelete
}: ConversationProps) {
  const queue = useMessageQueue()
  const [listening, setListening] = useState(false)
  const [inCall, setInCall] = useState(false)
  const readAloud = useReadAloud()

  const { messages, sendMessage, regenerate, stop, status, error } =
    useChat<ChatMessage>({
      id: chatId,
      messages: initialMessages,
      transport,
      onFinish: ({ messages, isAbort, isError }) => {
        const url = `${SITE.routes.chat}/${chatId}`
        if (!isError && window.location.pathname !== url) {
          window.history.replaceState(null, "", url)
        }
        onFinished(chatId, buildTitle(messages[0]))
        if (isAbort || isError) return
        const next = queue.takeNext()
        if (next) sendMessage({ text: next.text, files: next.files }, { body })
      }
    })

  const model = models.find((item) => item.id === modelId) ?? DEFAULT_MODEL
  const isBusy = status === "submitted" || status === "streaming"

  const body = {
    model: model.id,
    effort: model.reasoning ? effort : undefined
  }

  function send(text: string, files: FileUIPart[] = []) {
    if (!hasProvider) return onNeedKey()
    if (isBusy) return queue.add(text, files)
    sendMessage({ text, files }, { body })
  }

  async function sendFromCall(text: string) {
    if (isBusy) await stop()
    sendMessage(
      { text },
      { body: { ...body, ...voiceRequest(model.reasoning) } }
    )
  }

  const lastAnswer = messages.findLast((item) => item.role === "assistant")

  const composer = inCall ? (
    <VoiceCall
      busy={isBusy}
      answer={
        lastAnswer && { id: lastAnswer.id, text: messageText(lastAnswer) }
      }
      error={error?.message}
      onSend={sendFromCall}
      onStop={stop}
      onEnd={() => setInCall(false)}
    />
  ) : (
    <ChatForm
      status={status}
      models={models}
      failedProviders={failedProviders}
      model={model}
      onModelChange={onModelChange}
      effort={effort}
      onEffortChange={onEffortChange}
      queue={queue.queue}
      onRemoveQueued={queue.remove}
      needsKey={!hasProvider}
      onNeedKey={onNeedKey}
      onSend={send}
      onStop={stop}
      onListeningChange={(isListening) => {
        setListening(isListening)
        if (isListening) readAloud.stop()
      }}
      onStartCall={() => {
        readAloud.stop()
        setInCall(true)
      }}
    />
  )

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <ConversationHeader
        title={title}
        messages={messages}
        maxTokens={model.contextLength}
        onRename={onRename}
        onDelete={onDelete}
        onOpenSidebar={onOpenSidebar}
        onNewChat={onNewChat}
      />

      {messages.length === 0 ? (
        <EmptyState
          model={model}
          hasProvider={hasProvider}
          listening={listening}
          showOrb={!inCall}
          onNeedKey={onNeedKey}
          onSuggestion={send}
        >
          {composer}
        </EmptyState>
      ) : (
        <>
          <MessageList
            messages={messages}
            models={models}
            modelId={modelId}
            status={status}
            error={error}
            onRegenerate={() => regenerate({ body })}
            readAloud={readAloud}
          />
          <div className="mx-auto w-full max-w-3xl px-4 pb-4">
            {!inCall && <ReadAloudBar readAloud={readAloud} />}
            {composer}
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Los modelos gratuitos pueden equivocarse. Verifica la información
              importante.
            </p>
          </div>
        </>
      )}
    </main>
  )
}
