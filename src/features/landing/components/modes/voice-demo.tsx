"use client"

import { useEffect, useRef } from "react"
import {
  AudioLinesIcon,
  GlobeIcon,
  MicIcon,
  MicOffIcon,
  PhoneOffIcon
} from "lucide-react"
import type { MotionValue } from "motion/react"
import { Orb, pulse } from "@/components/orb"
import { SITE } from "@/config/site"
import { cn } from "@/libs/utils"
import { useDemoStage, useRevealCount } from "../../hooks/use-demo-progress"
import { DEMO, DEMO_TIMELINE } from "../../libs/content"
import { ORB_BY_STAGE } from "../../libs/demo"
import type { DemoStage } from "../../types"

const REQUEST_WORDS = DEMO.request.split(" ")
const ANSWER_WORDS = DEMO.voiceAnswer.split(" ")

const STATUS: Record<DemoStage, string> = {
  intro: "Te escucho",
  asking: "Te escucho",
  thinking: "Pensando…",
  answering: "Hablando…",
  done: "Te escucho"
}

/** Mitad "Habla" de la demo: transcripción palabra por palabra; cada una hace latir el orbe. */
export function VoiceDemo({
  progress,
  showOrb = false,
  className
}: {
  progress: MotionValue<number>
  /** En móvil el orbe va dentro del panel. */
  showOrb?: boolean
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

  const active = stage === "asking" || stage === "answering"

  return (
    <figure
      aria-label="Ejemplo de conversación por voz, mostrada como transcripción"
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
          Llamada de ejemplo · transcripción
        </span>
      </figcaption>

      <div className="flex items-center gap-3 px-2 pb-4">
        {showOrb && (
          <Orb
            state={ORB_BY_STAGE[stage]}
            size={96}
          />
        )}
        <p
          aria-live="polite"
          className="font-heading text-2xl font-semibold tracking-tight"
        >
          {STATUS[stage]}
        </p>
        <span
          aria-hidden
          className="ml-auto flex h-5 items-center gap-0.5"
        >
          {[0, 1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className={cn(
                "w-0.5 rounded-full bg-foreground transition-[height,opacity] duration-300",
                active ? "animate-voice-bar opacity-100" : "h-1 opacity-30"
              )}
              style={{ animationDelay: `${bar * 110}ms` }}
            />
          ))}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-end gap-4 overflow-hidden rounded-[20px] bg-background p-4 text-sm">
        {heard === 0 && stage === "intro" && (
          <p className="text-muted-foreground">
            Habla cuando quieras; puedes interrumpirla.
          </p>
        )}
        {heard > 0 && (
          <div>
            <p className="text-xs text-muted-foreground">Tú</p>
            <p className="mt-1">{REQUEST_WORDS.slice(0, heard).join(" ")}</p>
          </div>
        )}
        {spoken > 0 && (
          <div>
            <p className="text-xs text-muted-foreground">{SITE.brand.name}</p>
            <p className="mt-1">{ANSWER_WORDS.slice(0, spoken).join(" ")}</p>
          </div>
        )}
      </div>

      <div
        aria-hidden
        className="flex flex-wrap items-center gap-2 px-1 pt-3"
      >
        <span className="flex h-8 items-center gap-1.5 rounded-full bg-background px-3 text-xs">
          <GlobeIcon className="size-3.5" />
          Español · CO
        </span>
        <span className="hidden h-8 items-center gap-1.5 rounded-full bg-background px-3 text-xs sm:flex">
          <MicIcon className="size-3.5" />
          Micrófono
        </span>
        <span className="ml-auto grid size-8 place-items-center rounded-full bg-background">
          <MicOffIcon className="size-3.5" />
        </span>
        <span className="flex h-8 items-center gap-1.5 rounded-full bg-destructive/10 px-3 text-xs font-medium text-destructive">
          <PhoneOffIcon className="size-3.5" />
          Terminar
        </span>
      </div>
    </figure>
  )
}
