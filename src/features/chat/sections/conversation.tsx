"use client"

import { useState } from "react"
import type { Effort } from "@/libs/ai/efforts"
import { messageText } from "@/libs/ai/messages"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"
import { ChatForm } from "../components/composer/chat-form"
import { EmptyState } from "../components/empty-state"
import { ConversationHeader } from "../components/header/conversation-header"
import { MessageList } from "../components/messages/message-list"
import { useChatPlugs } from "../hooks/use-chat-plugs"
import { useConversation } from "../hooks/use-conversation"
import { useInitialPrompt } from "../hooks/use-initial-prompt"
import type { ChatMessage, ChatProject } from "../types"

interface ConversationProps {
  chatId: string
  /** `null` si la conversación no está en un proyecto. */
  project: ChatProject | null
  projects: ChatProject[]
  /** Devuelve el error, si hubo. */
  onMoveToProject: (projectId: string | null) => Promise<string | undefined>
  initialMessages: ChatMessage[]
  /** Mensaje para enviar al abrir (el cuadro rápido de un proyecto). */
  initialPrompt?: string
  models: ModelInfo[]
  modelsLoading: boolean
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
 * La conversación abierta: cabecera, mensajes y cuadro de texto (o la
 * llamada). Lo que hace (enviar, cola, permisos…) está en `useConversation`.
 */
export function Conversation({
  chatId,
  project,
  projects,
  onMoveToProject,
  initialMessages,
  initialPrompt,
  models,
  modelsLoading,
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
  const [listening, setListening] = useState(false)
  const [inCall, setInCall] = useState(false)
  const { VoiceCall, ReadAloudBar, useReadAloud } = useChatPlugs()
  const readAloud = useReadAloud()

  const model = models.find((item) => item.id === modelId) ?? DEFAULT_MODEL
  const {
    messages,
    status,
    error,
    isBusy,
    queue,
    send,
    sendFromCall,
    stop,
    regenerate,
    answerApproval
  } = useConversation({
    chatId,
    initialMessages,
    model,
    effort,
    projectId: project?.id,
    hasProvider,
    onNeedKey,
    onFinished
  })

  useInitialPrompt(initialPrompt, !modelsLoading, send)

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
        chatId={chatId}
        title={title}
        project={project}
        projects={projects}
        onMoveToProject={onMoveToProject}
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
            onRegenerate={regenerate}
            onToolApproval={answerApproval}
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
