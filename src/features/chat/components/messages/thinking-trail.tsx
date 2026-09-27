"use client"

import {
  type DynamicToolUIPart,
  type FileUIPart,
  type ToolUIPart,
  isToolUIPart
} from "ai"
import { FileTextIcon, ImageIcon, PaperclipIcon } from "lucide-react"
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep
} from "@/components/ai-elements/chain-of-thought"
import { ToolStep, describeToolCall } from "@/features/tools"
import { isArtifactCall } from "../../libs/artifacts"
import type { ChatMessage } from "../../types"

type Part = ChatMessage["parts"][number]
type ToolPart = ToolUIPart | DynamicToolUIPart

/** Un paso del hilo: lo que pensó, una herramienta o los archivos que leyó. */
export type TrailStep =
  | { kind: "reasoning"; text: string }
  | { kind: "tool"; part: ToolPart }
  | { kind: "files"; files: FileUIPart[] }

/** Lo que se dibuja de una respuesta: hilos de trabajo y las demás partes. */
export type MessageBlock =
  | { kind: "trail"; steps: TrailStep[] }
  | { kind: "part"; part: Part; index: number }

/**
 * Agrupa las partes seguidas de razonamiento y herramientas en un hilo. Los
 * archivos de la pregunta abren el primero (se leyeron antes que nada).
 */
export function messageBlocks(
  parts: Part[],
  files: FileUIPart[]
): MessageBlock[] {
  const blocks: MessageBlock[] = []

  parts.forEach((part, index) => {
    // Los separadores de pasos y el texto vacío no cortan el hilo.
    if (part.type === "step-start") return
    if (part.type === "text" && !part.text.trim()) return
    if (!isTrailPart(part)) {
      blocks.push({ kind: "part", part, index })
      return
    }
    const step = trailStep(part)
    const last = blocks.at(-1)
    if (!step) return
    if (last?.kind === "trail") last.steps.push(step)
    else blocks.push({ kind: "trail", steps: [step] })
  })

  if (files.length > 0) {
    const first = blocks[0]
    if (first?.kind === "trail") first.steps.unshift({ kind: "files", files })
    else blocks.unshift({ kind: "trail", steps: [{ kind: "files", files }] })
  }
  return blocks
}

// El razonamiento y las herramientas van en el hilo; el texto, los artefactos y
// los permisos pendientes se ven fuera.
function isTrailPart(part: Part): boolean {
  if (part.type === "reasoning") return true
  return (
    isToolUIPart(part) &&
    !isArtifactCall(part) &&
    part.state !== "approval-requested"
  )
}

// Una parte del hilo como paso; `null` si no dice nada (razonamiento vacío).
function trailStep(part: Part): TrailStep | null {
  if (part.type === "reasoning") {
    return part.text.trim() ? { kind: "reasoning", text: part.text } : null
  }
  return isToolUIPart(part) ? { kind: "tool", part } : null
}

/**
 * El hilo de trabajo de una respuesta, plegado. Mientras trabaja cuenta el paso
 * actual; al terminar, un resumen ("Pensó y usó 2 herramientas").
 */
export function ThinkingTrail({
  steps,
  active
}: {
  steps: TrailStep[]
  active: boolean
}) {
  const failed = steps.filter(
    (step) =>
      step.kind === "tool" && describeToolCall(step.part).status === "failed"
  ).length

  return (
    <ChainOfThought>
      <ChainOfThoughtHeader
        active={active}
        note={
          !active &&
          failed > 0 && (
            <span className="text-destructive">
              · {failed === 1 ? "1 falló" : `${failed} fallaron`}
            </span>
          )
        }
      >
        {active ? liveLabel(steps.at(-1)) : summary(steps)}
      </ChainOfThoughtHeader>

      <ChainOfThoughtContent>
        {steps.map((step, index) => {
          const isLast = active && index === steps.length - 1

          if (step.kind === "reasoning") {
            return (
              <ChainOfThoughtStep
                key={index}
                status={isLast ? "active" : "complete"}
              >
                <p
                  className={`leading-relaxed whitespace-pre-line ${isLast ? "text-foreground" : "text-muted-foreground"}`}
                >
                  {step.text.trim()}
                </p>
              </ChainOfThoughtStep>
            )
          }

          if (step.kind === "files") {
            return (
              <ChainOfThoughtStep
                key={index}
                icon={<PaperclipIcon />}
              >
                <p className="text-muted-foreground">
                  {step.files.length === 1
                    ? "Leyó 1 archivo"
                    : `Leyó ${step.files.length} archivos`}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {step.files.map((file, fileIndex) => (
                    <span
                      key={fileIndex}
                      className="inline-flex max-w-56 items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs"
                    >
                      {file.mediaType.startsWith("image/") ? (
                        <ImageIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <FileTextIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate">
                        {file.filename ?? "adjunto"}
                      </span>
                    </span>
                  ))}
                </div>
              </ChainOfThoughtStep>
            )
          }

          const info = describeToolCall(step.part)
          return (
            <ChainOfThoughtStep
              key={step.part.toolCallId}
              icon={<info.Icon />}
              status={
                info.status === "failed"
                  ? "failed"
                  : info.status === "running"
                    ? "active"
                    : "complete"
              }
            >
              <ToolStep part={step.part} />
            </ChainOfThoughtStep>
          )
        })}
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}

// Lo que está haciendo ahora, según el último paso.
function liveLabel(step: TrailStep | undefined): string {
  if (step?.kind === "tool") {
    const info = describeToolCall(step.part)
    return info.status === "running" ? info.runningLabel : "Pensando…"
  }
  if (step?.kind === "files") return "Leyendo los archivos…"
  return "Pensando…"
}

// "Pensó", "Pensó y usó 2 herramientas", "Leyó 1 archivo y pensó"…
function summary(steps: TrailStep[]): string {
  const tools = steps.filter((step) => step.kind === "tool")
  const files = steps.flatMap((step) =>
    step.kind === "files" ? step.files : []
  )
  const thought = steps.some((step) => step.kind === "reasoning")

  // Una sola herramienta y nada más: se dice qué hizo.
  if (tools.length === 1 && !thought && files.length === 0) {
    return describeToolCall(tools[0].part).label
  }

  const pieces = [
    files.length > 0 &&
      (files.length === 1 ? "leyó 1 archivo" : `leyó ${files.length} archivos`),
    thought && "pensó",
    tools.length > 0 &&
      (tools.length === 1
        ? "usó 1 herramienta"
        : `usó ${tools.length} herramientas`)
  ].filter((piece): piece is string => Boolean(piece))

  const text =
    pieces.length > 1
      ? `${pieces.slice(0, -1).join(", ")} y ${pieces.at(-1)}`
      : (pieces[0] ?? "pensó")
  return text.charAt(0).toUpperCase() + text.slice(1)
}
