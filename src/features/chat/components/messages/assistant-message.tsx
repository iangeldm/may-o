"use client"

import { Fragment, useState } from "react"
import { type FileUIPart, isToolUIPart } from "ai"
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  FileTextIcon,
  ImageIcon,
  PaperclipIcon,
  RotateCcwIcon,
  SquareIcon,
  Volume2Icon
} from "lucide-react"
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep
} from "@/components/ai-elements/chain-of-thought"
import {
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger
} from "@/components/ai-elements/sources"
import {
  Task,
  TaskContent,
  TaskItem,
  TaskItemFile,
  TaskTrigger
} from "@/components/ai-elements/task"
import { Markdown } from "@/components/markdown"
import { ModelMark } from "@/components/models/model-mark"
import { Orb } from "@/components/orb"
import { ToolCall } from "@/features/tools"
import type { ReadAloud } from "@/features/voice"
import { messageText } from "@/libs/ai/messages"
import type { ModelInfo } from "@/libs/ai/models"
import {
  isArtifactCall,
  splitArtifacts,
  toolArtifact,
  withoutArtifacts
} from "../../libs/artifacts"
import type { ChatMessage } from "../../types"
import { ArtifactCard } from "../artifacts/artifact-card"

interface AssistantMessageProps {
  message: ChatMessage
  model: ModelInfo
  files: FileUIPart[]
  isWriting: boolean
  onRegenerate?: () => void
  onToolApproval?: (approvalId: string, approved: boolean) => void
  readAloud: ReadAloud
  openArtifactId: string | null
  onOpenArtifact: (id: string) => void
}

/** Respuesta de la IA: firma, archivos leídos, razonamiento, herramientas, texto, fuentes y botones. */
export function AssistantMessage({
  message,
  model,
  files,
  isWriting,
  onRegenerate,
  onToolApproval,
  readAloud,
  openArtifactId,
  onOpenArtifact
}: AssistantMessageProps) {
  const speaking = readAloud.speakingId === message.id

  const text = messageText(message)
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
    <div className="flex flex-col gap-3">
      <Signature model={model} />

      <div className="flex flex-col gap-4">
        {files.length > 0 && <FilesRead files={files} />}

        {message.parts.map((part, index) => {
          if (part.type === "reasoning" && part.text.trim()) {
            return (
              <Reasoning
                key={index}
                text={part.text}
                isThinking={part.state === "streaming"}
              />
            )
          }
          // Una llamada a `artifact` sin contenido no se dibuja: el modelo la repite.
          if (isArtifactCall(part)) {
            const artifact = toolArtifact(part)
            if (!artifact) return null
            return (
              <ArtifactCard
                key={artifact.id}
                artifact={artifact}
                active={artifact.id === openArtifactId}
                onOpen={() => onOpenArtifact(artifact.id)}
              />
            )
          }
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
                {splitArtifacts(part.text, `${message.id}:${index}`).map(
                  (segment, n) =>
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
                        active={segment.artifact.id === openArtifactId}
                        onOpen={() => onOpenArtifact(segment.artifact.id)}
                      />
                    )
                )}
              </Fragment>
            )
          }
          return null
        })}

        {!isWriting && sources.length > 0 && (
          <Sources>
            <SourcesTrigger count={sources.length} />
            <SourcesContent>
              {sources.map((url) => (
                <Source
                  key={url}
                  href={url}
                  title={url.replace(/^https?:\/\/(www\.)?/, "")}
                />
              ))}
            </SourcesContent>
          </Sources>
        )}
      </div>

      {!isWriting && text && (
        <div className="-ml-2 flex gap-0.5">
          <CopyButton text={text} />
          <button
            type="button"
            onClick={() => readAloud.toggle(message.id, readable)}
            aria-pressed={speaking}
            aria-label={speaking ? "Dejar de leer" : "Leer en voz alta"}
            title={speaking ? "Dejar de leer" : "Leer en voz alta"}
            className={`grid size-8 place-items-center rounded-lg transition-colors hover:bg-muted hover:text-foreground ${
              speaking ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            {speaking ? (
              <SquareIcon className="size-3.5 fill-current" />
            ) : (
              <Volume2Icon className="size-4" />
            )}
          </button>
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label="Regenerar respuesta"
              title="Regenerar"
              className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <RotateCcwIcon className="size-4" />
            </button>
          )}
        </div>
      )}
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
      <span className="text-muted-foreground">{model.provider}</span>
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

/** Los archivos que el modelo recibió con la pregunta. */
function FilesRead({ files }: { files: FileUIPart[] }) {
  return (
    <Task defaultOpen={false}>
      <TaskTrigger title="Archivos">
        <button
          type="button"
          className="flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <PaperclipIcon className="size-4" />
          {files.length === 1
            ? "Leyó 1 archivo"
            : `Leyó ${files.length} archivos`}
          <ChevronDownIcon className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
        </button>
      </TaskTrigger>
      <TaskContent>
        {files.map((file, index) => (
          <TaskItem key={index}>
            Leyó{" "}
            <TaskItemFile>
              {file.mediaType.startsWith("image/") ? (
                <ImageIcon className="size-3" />
              ) : (
                <FileTextIcon className="size-3" />
              )}
              {file.filename ?? "adjunto"}
            </TaskItemFile>
          </TaskItem>
        ))}
      </TaskContent>
    </Task>
  )
}

/** El razonamiento como pasos (uno por párrafo), plegado. */
function Reasoning({
  text,
  isThinking
}: {
  text: string
  isThinking: boolean
}) {
  const steps = text
    .split(/\n\s*\n/)
    .map((step) => step.trim())
    .filter(Boolean)

  return (
    <ChainOfThought>
      <ChainOfThoughtHeader className="w-fit font-medium">
        <span className={isThinking ? "animate-pulse" : undefined}>
          {isThinking
            ? "Razonando…"
            : steps.length === 1
              ? "Razonó en 1 paso"
              : `Razonó en ${steps.length} pasos`}
        </span>
      </ChainOfThoughtHeader>
      <ChainOfThoughtContent className="space-y-4">
        {steps.map((step, index) => (
          <ChainOfThoughtStep
            key={index}
            label={step}
            status={
              isThinking && index === steps.length - 1 ? "active" : "complete"
            }
            className="leading-relaxed whitespace-pre-wrap"
          />
        ))}
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "Copiado" : "Copiar respuesta"}
      title={copied ? "Copiado" : "Copiar"}
      className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {copied ? (
        <CheckIcon className="size-4" />
      ) : (
        <CopyIcon className="size-4" />
      )}
    </button>
  )
}
