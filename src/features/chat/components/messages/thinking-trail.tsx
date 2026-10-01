"use client"

import { FileTextIcon, ImageIcon, PaperclipIcon } from "lucide-react"
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep
} from "@/components/ai-elements/chain-of-thought"
import { ToolStep, describeToolCall } from "@/features/tools"
import { plural } from "@/libs/format"
import type { TrailStep } from "../../libs/message-blocks"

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
              · {plural(failed, "falló", "fallaron")}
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
                  Leyó {plural(step.files.length, "archivo", "archivos")}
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
    files.length > 0 && `leyó ${plural(files.length, "archivo", "archivos")}`,
    thought && "pensó",
    tools.length > 0 &&
      `usó ${plural(tools.length, "herramienta", "herramientas")}`
  ].filter((piece): piece is string => Boolean(piece))

  const text =
    pieces.length > 1
      ? `${pieces.slice(0, -1).join(", ")} y ${pieces.at(-1)}`
      : (pieces[0] ?? "pensó")
  return text.charAt(0).toUpperCase() + text.slice(1)
}
