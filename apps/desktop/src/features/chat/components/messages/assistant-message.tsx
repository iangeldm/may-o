"use client"

import { Fragment } from "react"
import { type FileUIPart, isToolUIPart } from "ai"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  GitBranchPlusIcon,
  SquareIcon,
  Volume2Icon
} from "lucide-react"
import {
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger
} from "@/components/ai-elements/sources"
import { Markdown } from "@/components/markdown"
import { ModelMark } from "@/components/models/model-mark"
import { Orb } from "@/components/orb"
import { ToolCall } from "@/features/tools"
import type { ReadAloud } from "@/features/voice"
import { messageText } from "@/libs/ai/messages"
import type { ModelInfo } from "@/libs/ai/models"
import type { PlanChoice } from "../../hooks/use-conversation"
import {
  isArtifactCall,
  messageArtifacts,
  splitArtifacts,
  toolArtifact,
  withoutArtifacts
} from "../../libs/artifacts"
import { isClarify, isPlanExit, messageBlocks } from "../../libs/message-blocks"
import type { ChatMessage } from "../../types"
import { ArtifactCard } from "../artifacts/artifact-card"
import { DownloadAll } from "../artifacts/download-menu"
import {
  ClarifyCard,
  CompactionNote,
  PlanCard,
  ProfileNote,
  SteerNote,
  TodoList
} from "./agent-parts"
import {
  ActionButton,
  AnswerStats,
  CopyButton,
  MessageActions
} from "./message-actions"
import { RegenerateMenu } from "./regenerate-menu"
import { ThinkingTrail } from "./thinking-trail"

interface AssistantMessageProps {
  message: ChatMessage
  model: ModelInfo
  files: FileUIPart[]
  isWriting: boolean
  /** Solo en la última respuesta: regenerarla (con otro modelo, de la lista). */
  regenerate?: {
    models: ModelInfo[]
    onRegenerate: (model?: ModelInfo) => void
  }
  onToolApproval?: (
    approvalId: string,
    approved: boolean,
    reason?: string
  ) => void
  /** Responder una pregunta del agente (clarify). */
  onClarify?: (toolCallId: string, answers: Record<string, string>) => void
  /** Elegir cómo seguir después del plan (modo Plan). */
  onPlan?: (toolCallId: string, choice: PlanChoice) => void
  /** Sin ella (p. ej. en un chat compartido) no hay "Leer en voz alta". */
  readAloud?: ReadAloud
  /** Qué artefacto está abierto en el panel y cómo abrir otro. */
  artifacts: { openId: string | null; onOpen: (id: string) => void }
  /** Si se regeneró: cuál de las respuestas se ve ("‹ 2/3 ›"). */
  versions?: { index: number; total: number; onChange: (index: number) => void }
  /** «Bifurcar» (Work): una conversación nueva hasta esta respuesta. */
  onFork?: () => void
}

/** Respuesta de la IA: firma, hilo de trabajo, texto, artefactos, fuentes y botones. */
export function AssistantMessage({
  message,
  model,
  files,
  isWriting,
  regenerate,
  onToolApproval,
  onClarify,
  onPlan,
  readAloud,
  artifacts,
  versions,
  onFork
}: AssistantMessageProps) {
  const speaking = readAloud?.speakingId === message.id

  const text = messageText(message)
  const blocks = messageBlocks(message.parts, files)
  const finished = messageArtifacts(message).filter(
    (artifact) => artifact.complete
  )
  // Sin el código de los artefactos: para leer en voz alta y buscar fuentes.
  const readable = withoutArtifacts(text)

  const sources = [
    ...new Set([
      ...message.parts.flatMap((part) =>
        part.type === "source-url" ? [part.url] : []
      ),
      ...(readable.match(/https?:\/\/[^\s)\]>"'`]+/g) ?? []).map((url) =>
        url.replace(/[.,;:!?]+$/, "")
      )
    ])
  ]

  return (
    <div className="group/message flex flex-col gap-3">
      <Signature model={model} />

      <div className="flex flex-col gap-4">
        {blocks.map((block, blockIndex) => {
          if (block.kind === "trail") {
            return (
              <ThinkingTrail
                key={`trail-${blockIndex}`}
                steps={block.steps}
                active={isWriting && blockIndex === blocks.length - 1}
              />
            )
          }

          const { part, index } = block
          // Una llamada a `artifact` sin contenido no se dibuja: el modelo la repite.
          if (isArtifactCall(part)) {
            const artifact = toolArtifact(part)
            if (!artifact) return null
            return (
              <ArtifactCard
                key={artifact.id}
                artifact={artifact}
                active={artifact.id === artifacts.openId}
                onOpen={() => artifacts.onOpen(artifact.id)}
              />
            )
          }
          // El plan del modo Plan: se lee y se elige cómo ejecutarlo.
          if (isPlanExit(part)) {
            const plan = String((part.input as { plan?: string })?.plan ?? "")
            if (!plan) return null
            return (
              <PlanCard
                key={part.toolCallId}
                toolCallId={part.toolCallId}
                plan={plan}
                chosen={
                  part.state === "output-available"
                    ? (part.output as PlanChoice)
                    : undefined
                }
                onChoose={onPlan}
              />
            )
          }
          // Una pregunta del agente: formulario (o lo que se respondió).
          if (isClarify(part)) {
            const input = (part.input ?? {}) as {
              questions?: Parameters<typeof ClarifyCard>[0]["questions"]
            }
            if (!input.questions) return null
            const output =
              part.state === "output-available"
                ? (part.output as { answers?: Record<string, string> })
                : undefined
            return (
              <ClarifyCard
                key={part.toolCallId}
                toolCallId={part.toolCallId}
                questions={input.questions}
                answers={
                  output?.answers ??
                  (part.state === "output-error" ? {} : undefined)
                }
                onAnswer={onClarify}
              />
            )
          }
          // La tarjeta para permitir (o no) una herramienta.
          if (isToolUIPart(part)) {
            return (
              <ToolCall
                key={part.toolCallId}
                part={part}
                onApproval={onToolApproval}
              />
            )
          }
          if (part.type === "text") {
            return (
              <Fragment key={index}>
                {splitArtifacts(
                  part.text,
                  `${message.id}:${index}`,
                  part.state !== "streaming"
                ).map((segment, n) =>
                  segment.kind === "text" ? (
                    <Markdown
                      key={n}
                      text={segment.text}
                      isWriting={isWriting}
                    />
                  ) : (
                    <ArtifactCard
                      key={n}
                      artifact={segment.artifact}
                      active={segment.artifact.id === artifacts.openId}
                      onOpen={() => artifacts.onOpen(segment.artifact.id)}
                    />
                  )
                )}
              </Fragment>
            )
          }
          if (part.type === "data-todo") {
            const data = part.data as {
              items: Parameters<typeof TodoList>[0]["items"]
            }
            return (
              <TodoList
                key={index}
                items={data.items}
              />
            )
          }
          if (part.type === "data-profile") {
            const data = part.data as { profile: string; reason: string }
            return (
              <ProfileNote
                key={index}
                {...data}
              />
            )
          }
          if (part.type === "data-steer") {
            return (
              <SteerNote
                key={index}
                text={(part.data as { text: string }).text}
              />
            )
          }
          if (part.type === "data-compaction") {
            return (
              <CompactionNote
                key={index}
                summary={(part.data as { summary: string }).summary}
              />
            )
          }
          return null
        })}

        {!isWriting && finished.length > 1 && (
          <DownloadAll artifacts={finished} />
        )}

        {!isWriting && sources.length > 0 && (
          <Sources>
            <SourcesTrigger count={sources.length} />
            <SourcesContent>
              {sources.map((url) => (
                <Source
                  key={url}
                  href={url}
                  title={url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}
                />
              ))}
            </SourcesContent>
          </Sources>
        )}
      </div>

      {!isWriting && text && (
        <MessageActions
          createdAt={message.metadata?.createdAt}
          pinned={Boolean(regenerate)}
        >
          {versions && <VersionPager {...versions} />}
          <CopyButton text={text} />
          {readAloud && (
            <ActionButton
              label={speaking ? "Dejar de leer" : "Leer en voz alta"}
              onClick={() => readAloud.toggle(message.id, readable)}
              aria-pressed={speaking}
              className={speaking ? "text-foreground" : ""}
            >
              {speaking ? (
                <SquareIcon className="size-3.5 fill-current" />
              ) : (
                <Volume2Icon className="size-4" />
              )}
            </ActionButton>
          )}
          {onFork && (
            <ActionButton
              label="Bifurcar desde aquí"
              onClick={onFork}
            >
              <GitBranchPlusIcon className="size-4" />
            </ActionButton>
          )}
          {regenerate && (
            <RegenerateMenu
              models={regenerate.models}
              current={model}
              onRegenerate={regenerate.onRegenerate}
            />
          )}
          <AnswerStats metadata={message.metadata} />
        </MessageActions>
      )}
    </div>
  )
}

/** "‹ 2/3 ›": pasa entre las respuestas a la misma pregunta. */
function VersionPager({
  index,
  total,
  onChange
}: {
  index: number
  total: number
  onChange: (index: number) => void
}) {
  return (
    <div className="flex items-center text-xs text-muted-foreground tabular-nums">
      <ActionButton
        label="Respuesta anterior"
        disabled={index === 0}
        onClick={() => onChange(index - 1)}
        className="size-7 disabled:opacity-40"
      >
        <ChevronLeftIcon className="size-4" />
      </ActionButton>
      <span aria-live="polite">
        {index + 1}/{total}
      </span>
      <ActionButton
        label="Respuesta siguiente"
        disabled={index === total - 1}
        onClick={() => onChange(index + 1)}
        className="size-7 disabled:opacity-40"
      >
        <ChevronRightIcon className="size-4" />
      </ActionButton>
    </div>
  )
}

function Signature({ model }: { model: ModelInfo }) {
  return (
    <p className="flex items-center gap-2 text-sm">
      <ModelMark
        modelId={model.id}
        provider={model.provider}
      />
      <span className="font-semibold">{model.name}</span>
      {/* Una respuesta importada ("import:ChatGPT") no repite el nombre. */}
      {model.provider !== model.name && (
        <span className="text-muted-foreground">{model.provider}</span>
      )}
    </p>
  )
}

/** Línea que marca cuando responde otro modelo. */
export function Relay({ model }: { model: ModelInfo }) {
  return (
    <p className="mx-auto w-fit rounded-full bg-sidebar px-3 py-1 text-xs font-medium text-muted-foreground">
      Ahora responde {model.name}
    </p>
  )
}

/** Mientras llega la primera palabra. */
export function Thinking({ model }: { model: ModelInfo }) {
  return (
    <div className="flex flex-col gap-3">
      <Signature model={model} />
      <div
        role="status"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <div aria-hidden>
          <Orb
            state="thinking"
            className="size-8"
          />
        </div>
        <span className="animate-pulse">{model.name} está pensando…</span>
      </div>
    </div>
  )
}
