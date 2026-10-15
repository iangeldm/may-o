"use client"

import { useState } from "react"
import type { ChatStatus } from "ai"
import { ArrowDownIcon, CircleAlertIcon, TriangleAlertIcon } from "lucide-react"
import { useStickToBottom } from "use-stick-to-bottom"
import type { ReadAloud } from "@/features/voice"
import { type ModelInfo, findModel } from "@/libs/ai/models"
import type { PlanChoice, RetryNotice } from "../../hooks/use-conversation"
import { hasContent, showVersion } from "../../libs/messages"
import type { ChatMessage } from "../../types"
import { RetryNote } from "./agent-parts"
import { AssistantMessage, Relay, Thinking } from "./assistant-message"
import { UserMessage } from "./user-message"

interface MessageListProps {
  messages: ChatMessage[]
  /** Todos los modelos: firman cada respuesta, aunque estén ocultos. */
  models: ModelInfo[]
  /** Los que se ofrecen al regenerar con otro modelo (sin los ocultos). */
  pickableModels: ModelInfo[]
  /** El modelo elegido: firma la respuesta mientras no llega la suya. */
  modelId: string
  status: ChatStatus
  error?: Error
  onRegenerate: (model?: ModelInfo) => void
  onEdit: (messageId: string, text: string) => void
  onToolApproval: (
    approvalId: string,
    approved: boolean,
    reason?: string
  ) => void
  /** El agente de Work: responder sus preguntas y ver sus reintentos. */
  agent?: {
    onClarify: (toolCallId: string, answers: Record<string, string>) => void
    onPlan: (toolCallId: string, choice: PlanChoice) => void
    retry: RetryNotice | null
    /** «Volver aquí» en tus mensajes. */
    onRewind?: (messageId: string) => void
    /** «Bifurcar desde aquí» en las respuestas. */
    onFork?: (messageId: string) => void
  }
  readAloud: ReadAloud
  openArtifactId: string | null
  onOpenArtifact: (id: string) => void
}

/** Mientras la respuesta no muestra nada, solo aparece "está pensando…". */
export function MessageList({
  messages,
  models,
  pickableModels,
  modelId,
  status,
  error,
  onRegenerate,
  onEdit,
  onToolApproval,
  agent,
  readAloud,
  openArtifactId,
  onOpenArtifact
}: MessageListProps) {
  const { scrollRef, contentRef, isAtBottom, scrollToBottom } =
    useStickToBottom()
  // Qué versión se ve de cada respuesta regenerada (sin valor: la actual).
  const [shownVersions, setShownVersions] = useState<Record<string, number>>({})

  const isBusy = status === "submitted" || status === "streaming"

  const lastMessage = messages.at(-1)
  const waitingForContent =
    isBusy &&
    (lastMessage?.role === "user" ||
      (lastMessage?.role === "assistant" && !hasContent(lastMessage)))

  const modelOf = (message?: ChatMessage) =>
    findModel(models, message?.metadata?.model ?? modelId)

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        className="h-full overflow-y-auto"
      >
        <div
          ref={contentRef}
          className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-6 pb-10"
        >
          {messages.map((message, index) => {
            if (message.role === "user") {
              return (
                <UserMessage
                  key={message.id}
                  message={message}
                  onEdit={
                    isBusy ? undefined : (text) => onEdit(message.id, text)
                  }
                  onRewind={
                    isBusy || !agent?.onRewind
                      ? undefined
                      : () => agent.onRewind?.(message.id)
                  }
                />
              )
            }

            const isLast = index === messages.length - 1
            if (isLast && waitingForContent) return null

            const versions = message.metadata?.versions ?? []
            const shown = shownVersions[message.id] ?? versions.length
            const view = showVersion(message, shown)
            const model = modelOf(view)
            const previous = messages
              .slice(0, index)
              .findLast((item) => item.role === "assistant")
            const isRelay =
              previous !== undefined && modelOf(previous).id !== model.id
            const question = messages[index - 1]
            const files =
              question?.role === "user"
                ? question.parts.filter((part) => part.type === "file")
                : []

            return (
              <div
                key={message.id}
                className="flex flex-col gap-8"
              >
                {isRelay && <Relay model={model} />}
                <AssistantMessage
                  message={view}
                  model={model}
                  files={files}
                  isWriting={isLast && status === "streaming"}
                  regenerate={
                    isLast && !isBusy
                      ? {
                          models: pickableModels,
                          onRegenerate: (other) => onRegenerate(other)
                        }
                      : undefined
                  }
                  onToolApproval={view === message ? onToolApproval : undefined}
                  onClarify={
                    view === message && isLast ? agent?.onClarify : undefined
                  }
                  onPlan={
                    view === message && isLast ? agent?.onPlan : undefined
                  }
                  readAloud={readAloud}
                  artifacts={{ openId: openArtifactId, onOpen: onOpenArtifact }}
                  versions={
                    versions.length > 0
                      ? {
                          index: shown,
                          total: versions.length + 1,
                          onChange: (index) =>
                            setShownVersions({
                              ...shownVersions,
                              [message.id]: index
                            })
                        }
                      : undefined
                  }
                  onFork={
                    isBusy || !agent?.onFork || !hasContent(message)
                      ? undefined
                      : () => agent.onFork?.(message.id)
                  }
                />
                {isLast && message.metadata?.spendWarning && (
                  <p
                    role="status"
                    className="-mt-4 flex items-start gap-2 rounded-xl bg-warning/10 px-4 py-3 text-sm text-warning"
                  >
                    <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
                    {message.metadata.spendWarning}
                  </p>
                )}
              </div>
            )
          })}

          {isBusy && agent?.retry && <RetryNote retry={agent.retry} />}

          {waitingForContent && (
            <Thinking
              model={modelOf(
                lastMessage?.role === "assistant" ? lastMessage : undefined
              )}
            />
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" />
              <p className="flex-1 leading-relaxed">{error.message}</p>
              <button
                type="button"
                onClick={() => onRegenerate()}
                className="-my-1 shrink-0 rounded-lg px-2.5 py-1 font-medium text-foreground hover:bg-background/60"
              >
                Reintentar
              </button>
            </div>
          )}
        </div>
      </div>

      {!isAtBottom && (
        <button
          type="button"
          onClick={() => scrollToBottom()}
          aria-label="Ir al final"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-background p-2 shadow-md hover:bg-muted"
        >
          <ArrowDownIcon className="size-4" />
        </button>
      )}
    </div>
  )
}
