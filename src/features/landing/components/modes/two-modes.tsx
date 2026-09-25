"use client"

import { useRef, useState, useSyncExternalStore } from "react"
import {
  type MotionValue,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll
} from "motion/react"
import { Orb } from "@/components/orb"
import { useDemoStage } from "../../hooks/use-demo-progress"
import { ORB_BY_STAGE } from "../../libs/demo"
import type { DemoStage } from "../../types"
import { ChatDemo } from "./chat-demo"
import { VoiceDemo } from "./voice-demo"

const EASE = [0.16, 1, 0.3, 1] as const

const CAPTION: Record<DemoStage, string> = {
  intro: "La misma petición",
  asking: "Te escucha",
  thinking: "Piensa",
  answering: "Responde",
  done: "Lista para lo siguiente"
}

/**
 * En escritorio queda fija mientras el scroll mueve la demo; en móvil cada
 * panel se anima solo.
 */
export function TwoModes() {
  const desktop = useMediaQuery("(min-width: 1024px)")

  return (
    <section
      id="como-funciona"
      aria-labelledby="modes-title"
      className="scroll-mt-24"
    >
      {desktop ? <PinnedModes /> : <StackedModes />}
    </section>
  )
}

function ModesHeading() {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h2
        id="modes-title"
        className="font-heading text-4xl leading-[1.05] font-semibold tracking-[-0.02em] text-balance md:text-5xl"
      >
        Escríbele o háblale.
      </h2>
      <p className="mt-4 text-balance text-muted-foreground md:text-lg">
        Pide lo mismo como te quede más cómodo: por chat, con archivos y
        formato, o en una llamada que puedes interrumpir. Te entiende igual.
      </p>
    </div>
  )
}

function useDemoProgress(scroll: MotionValue<number>) {
  const reduce = useReducedMotion()
  const finished = useMotionValue(1)
  return reduce ? finished : scroll
}

function PinnedModes() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"]
  })
  const progress = useDemoProgress(scrollYProgress)
  const stage = useDemoStage(progress)

  const [entered, setEntered] = useState(() => progress.get() > 0.03)
  useMotionValueEvent(progress, "change", (value) => setEntered(value > 0.03))
  const panel = (side: 1 | -1) => ({
    x: entered ? 0 : 140 * side,
    opacity: entered ? 1 : 0.35,
    filter: entered ? "blur(0px)" : "blur(8px)"
  })

  return (
    <div
      ref={ref}
      className="relative h-[330vh]"
    >
      <div className="sticky top-[100px] flex h-[calc(100dvh-100px)] flex-col justify-center gap-10 px-6 py-8">
        <ModesHeading />

        <div className="mx-auto grid h-[min(460px,calc(100dvh-340px))] min-h-[380px] w-full max-w-6xl grid-cols-[minmax(0,1fr)_240px_minmax(0,1fr)] items-stretch gap-6">
          <motion.div
            initial={false}
            animate={panel(1)}
            transition={{ duration: 0.8, ease: EASE }}
            className="min-h-0"
          >
            <ChatDemo
              progress={progress}
              className="h-full"
            />
          </motion.div>

          <div className="flex flex-col items-center justify-center gap-2">
            <Orb
              state={ORB_BY_STAGE[stage]}
              size={260}
            />
            <p
              aria-hidden
              className="text-sm text-muted-foreground"
            >
              {CAPTION[stage]}
            </p>
          </div>

          <motion.div
            initial={false}
            animate={panel(-1)}
            transition={{ duration: 0.8, ease: EASE }}
            className="min-h-0"
          >
            <VoiceDemo
              progress={progress}
              className="h-full"
            />
          </motion.div>
        </div>
      </div>
    </div>
  )
}

function StackedModes() {
  return (
    <div className="flex flex-col gap-8 px-4 py-20">
      <ModesHeading />
      <StackedPanel kind="chat" />
      <StackedPanel kind="voice" />
    </div>
  )
}

function StackedPanel({ kind }: { kind: "chat" | "voice" }) {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.9", "end 0.45"]
  })
  const progress = useDemoProgress(scrollYProgress)
  const stage = useDemoStage(progress)

  return (
    <div
      ref={ref}
      className="mx-auto flex w-full max-w-md flex-col items-center gap-6"
    >
      {kind === "chat" ? (
        <>
          <div className="flex flex-col items-center gap-1">
            <Orb
              state={ORB_BY_STAGE[stage]}
              size={180}
            />
            <p
              aria-hidden
              className="text-sm text-muted-foreground"
            >
              {CAPTION[stage]}
            </p>
          </div>
          <ChatDemo
            progress={progress}
            className="h-[440px] w-full"
          />
        </>
      ) : (
        <VoiceDemo
          progress={progress}
          showOrb
          className="h-[480px] w-full"
        />
      )}
    </div>
  )
}

/** ¿Se cumple la media query? En el servidor, `false` (versión móvil). */
function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener("change", onChange)
      return () => media.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
    () => false
  )
}
