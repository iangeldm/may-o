"use client"

import { MessageSquareIcon } from "lucide-react"
import type { MotionValue } from "motion/react"
import { Orb } from "@/components/orb"
import { DEFAULT_MODEL } from "@/libs/ai/models"
import { cn } from "@/libs/utils"
import { useDemoStage, useRevealCount } from "../../hooks/use-demo-progress"
import { DEMO, DEMO_TIMELINE } from "../../libs/content"
import { DemoAnswerActions, DemoComposer, DemoSignature } from "../demo-pieces"

/**
 * Mitad "Escribe" de la demo, armada como el chat de verdad: la conversación
 * sobre papel y el cuadro de texto abajo. El scroll escribe la petición y la
 * respuesta.
 */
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

      <div className="flex min-h-0 flex-1 flex-col gap-4 rounded-[20px] bg-background p-3">
        <div className="flex min-h-0 flex-1 flex-col justify-end gap-5 overflow-hidden px-1">
          {sent && (
            <p className="ml-auto max-w-[85%] rounded-[20px] bg-muted px-4 py-2.5 text-sm">
              {DEMO.request}
            </p>
          )}

          {sent && (
            <div className="flex flex-col gap-3">
              <DemoSignature />
              {stage === "thinking" ? (
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Orb
                    state="thinking"
                    size={32}
                  />
                  <span className="animate-pulse">
                    {DEFAULT_MODEL.name} está pensando…
                  </span>
                </span>
              ) : (
                <p className="text-sm leading-relaxed whitespace-pre-line">
                  {DEMO.chatAnswer.slice(0, answered)}
                </p>
              )}
              <DemoAnswerActions
                speed="48.6 tok/s"
                time="2.4 s"
                className={cn(
                  "transition-opacity duration-300",
                  stage === "done" ? "opacity-100" : "opacity-0"
                )}
              />
            </div>
          )}
        </div>

        <DemoComposer
          text={draft}
          typing={Boolean(draft)}
        />
      </div>
    </figure>
  )
}
