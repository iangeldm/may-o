"use client"

import {
  ArrowUpIcon,
  CopyIcon,
  MessageSquareIcon,
  MicIcon,
  PaperclipIcon,
  RefreshCwIcon,
  ShuffleIcon
} from "lucide-react"
import type { MotionValue } from "motion/react"
import { Orb } from "@/features/may-o"
import { cn } from "@/libs/utils"
import { useDemoStage, useRevealCount } from "../../hooks/use-demo-progress"
import { DEMO, DEMO_TIMELINE } from "../../libs/content"

/** Mitad "Escribe" de la demo: el scroll escribe la petición y la respuesta. */
export function ChatDemo({
  progress,
  className
}: {
  progress: MotionValue<number>
  className?: string
}) {
  const stage = useDemoStage(progress)
  const typed = useRevealCount(
    progress,
    DEMO_TIMELINE.ask[0],
    DEMO_TIMELINE.ask[1],
    DEMO.request.length
  )
  const answered = useRevealCount(
    progress,
    DEMO_TIMELINE.answer[0],
    DEMO_TIMELINE.answer[1],
    DEMO.chatAnswer.length
  )

  const sent = stage === "thinking" || stage === "answering" || stage === "done"
  const draft = sent ? "" : DEMO.request.slice(0, typed)

  return (
    <figure
      aria-label="Ejemplo de conversación por chat"
      className={cn("flex flex-col rounded-[28px] bg-sidebar p-3", className)}
    >
      <figcaption className="flex items-center justify-between gap-3 px-2 pt-1 pb-3">
        <span className="flex items-center gap-2 text-sm font-medium">
          <MessageSquareIcon
            aria-hidden
            className="size-4"
          />
          Escribe
        </span>
        <span className="text-xs text-muted-foreground">Chat de ejemplo</span>
      </figcaption>

      <div className="flex min-h-0 flex-1 flex-col justify-end gap-5 overflow-hidden px-2 pb-4">
        {sent && (
          <p className="ml-auto max-w-[85%] rounded-[20px] bg-muted px-4 py-2.5 text-sm">
            {DEMO.request}
          </p>
        )}

        {sent && (
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-2 text-xs">
              <span
                aria-hidden
                className="grid size-5 place-items-center rounded-md bg-muted"
              >
                <ShuffleIcon className="size-3" />
              </span>
              <span className="font-semibold">Automático</span>
              <span className="text-muted-foreground">OpenRouter · gratis</span>
            </span>

            {stage === "thinking" ? (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Orb
                  state="thinking"
                  size={32}
                />
                está pensando…
              </span>
            ) : (
              <p className="text-sm leading-relaxed whitespace-pre-line">
                {DEMO.chatAnswer.slice(0, answered)}
              </p>
            )}

            <span
              aria-hidden
              className={cn(
                "flex gap-1 text-muted-foreground transition-opacity duration-300",
                stage === "done" ? "opacity-100" : "opacity-0"
              )}
            >
              <CopyIcon className="size-3.5" />
              <RefreshCwIcon className="ml-2 size-3.5" />
            </span>
          </div>
        )}
      </div>

      <div className="rounded-[20px] bg-background p-2 shadow-sm">
        <p
          className={cn(
            "min-h-12 px-2 pt-1.5 text-sm",
            draft ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {draft || "Pregunta lo que quieras…"}
          {draft && !sent && (
            <span
              aria-hidden
              className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-foreground"
            />
          )}
        </p>
        <div
          aria-hidden
          className="flex items-center gap-1 text-muted-foreground"
        >
          <PaperclipIcon className="m-2 size-4" />
          <span className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-foreground">
            <ShuffleIcon className="size-3.5" />
            Automático
          </span>
          <MicIcon className="m-2 ml-auto size-4" />
          <span
            className={cn(
              "grid size-8 place-items-center rounded-full bg-foreground text-background transition-opacity",
              draft ? "opacity-100" : "opacity-25"
            )}
          >
            <ArrowUpIcon className="size-4" />
          </span>
        </div>
      </div>
    </figure>
  )
}
