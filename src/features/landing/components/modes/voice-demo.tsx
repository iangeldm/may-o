"use client"

import { useEffect, useRef } from "react"
import {
  AudioLinesIcon,
  ChevronDownIcon,
  GlobeIcon,
  MicIcon,
  PhoneOffIcon,
  SquareIcon
} from "lucide-react"
import type { MotionValue } from "motion/react"
import { Orb, pulse } from "@/components/orb"
import { cn } from "@/libs/utils"
import { useDemoStage, useRevealCount } from "../../hooks/use-demo-progress"
import { DEMO, DEMO_TIMELINE } from "../../libs/content"
import { ORB_BY_STAGE } from "../../libs/demo"
import type { DemoStage } from "../../types"
import { DemoSignature } from "../demo-pieces"

const REQUEST_WORDS = DEMO.request.split(" ")
const ANSWER_WORDS = DEMO.voiceAnswer.split(" ")

// Lo mismo que dice el panel de la llamada en la app (`callStatus`).
const STATUS: Record<DemoStage, { label: string; caption: string }> = {
  intro: { label: "Te escucho", caption: "Habla cuando quieras." },
  asking: { label: "Te escucho", caption: "" },
  thinking: { label: "Pensando…", caption: "Habla para interrumpir." },
  answering: {
    label: "Hablando…",
    caption: "Habla o toca la esfera para interrumpir."
  },
  done: { label: "Te escucho", caption: "Habla cuando quieras." }
}

const CHIP =
  "flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-background px-3 text-xs font-medium"

/**
 * Mitad "Habla" de la demo, como la llamada de verdad: la conversación queda
 * a la vista y el panel de la llamada ocupa el lugar del cuadro de texto.
 * Cada palabra hace latir el orbe.
 */
export function VoiceDemo({
  progress,
  className
}: {
  progress: MotionValue<number>
  className?: string
}) {
  const stage = useDemoStage(progress)
  const heard = useRevealCount(
    progress,
    DEMO_TIMELINE.ask[0],
    DEMO_TIMELINE.ask[1],
    REQUEST_WORDS.length
  )
  const spoken = useRevealCount(
    progress,
    DEMO_TIMELINE.answer[0],
    DEMO_TIMELINE.answer[1],
    ANSWER_WORDS.length
  )

  const lastHeard = useRef(heard)
  const lastSpoken = useRef(spoken)
  useEffect(() => {
    if (heard > lastHeard.current) pulse("user", 0.55)
    if (spoken > lastSpoken.current) pulse("ai", 0.6)
    lastHeard.current = heard
    lastSpoken.current = spoken
  }, [heard, spoken])

  const sent = stage === "thinking" || stage === "answering" || stage === "done"
  const status = STATUS[stage]
  // Mientras hablas, la línea de abajo es lo que va escuchando (en tinta).
  const caption =
    stage === "asking"
      ? REQUEST_WORDS.slice(0, heard).join(" ")
      : status.caption

  return (
    <figure
      aria-label="Ejemplo de conversación por voz"
      className={cn("flex flex-col rounded-[28px] bg-sidebar p-3", className)}
    >
      <figcaption className="flex items-center justify-between gap-3 px-2 pt-1 pb-3">
        <span className="flex items-center gap-2 text-sm font-medium">
          <AudioLinesIcon
            aria-hidden
            className="size-4"
          />
          Habla
        </span>
        <span className="text-xs text-muted-foreground">
          Llamada de ejemplo
        </span>
      </figcaption>

      <div className="flex min-h-0 flex-1 flex-col gap-4 rounded-[20px] bg-background p-3">
        <div className="flex min-h-0 flex-1 flex-col justify-end gap-5 overflow-hidden px-1 text-sm">
          {sent && (
            <p className="ml-auto max-w-[85%] rounded-[20px] bg-muted px-4 py-2.5">
              {DEMO.request}
            </p>
          )}
          {spoken > 0 && (
            <div className="flex flex-col gap-3">
              <DemoSignature />
              <p className="leading-relaxed">
                {ANSWER_WORDS.slice(0, spoken).join(" ")}
              </p>
            </div>
          )}
        </div>

        <section
          aria-label="Panel de la llamada"
          className="@container rounded-3xl bg-sidebar p-3"
        >
          <div className="flex items-center gap-3">
            <Orb
              state={ORB_BY_STAGE[stage]}
              size={56}
            />
            <div
              aria-live="polite"
              className="min-w-0 flex-1"
            >
              <p className="font-heading text-lg font-semibold tracking-tight">
                {status.label}
              </p>
              <p
                className={cn(
                  "line-clamp-2 text-sm",
                  stage === "asking"
                    ? "text-foreground"
                    : "text-muted-foreground"
                )}
              >
                {caption}
              </p>
            </div>
          </div>

          <div
            aria-hidden
            className="mt-3 flex items-center gap-1.5"
          >
            <span className={CHIP}>
              <GlobeIcon className="size-3.5 text-muted-foreground" />
              Español · CO
              <ChevronDownIcon className="size-3.5 text-muted-foreground" />
            </span>
            {/* Según el ancho del panel (no de la pantalla): así la fila nunca se parte. */}
            <span className={cn(CHIP, "hidden @md:flex")}>
              <MicIcon className="size-3.5 text-muted-foreground" />
              Micrófono
            </span>
            <span className="ml-auto grid size-8 shrink-0 place-items-center rounded-full bg-background">
              <MicIcon className="size-3.5" />
            </span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-background">
              <SquareIcon className="size-3 fill-current" />
            </span>
            <span className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-destructive px-3 text-xs font-medium text-white">
              <PhoneOffIcon className="size-3.5" />
              Terminar
            </span>
          </div>
        </section>
      </div>
    </figure>
  )
}
