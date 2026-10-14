"use client"

import { useEffect, useRef, useState } from "react"
import { XIcon } from "lucide-react"
import { Orb, pulse, readLevel } from "@/components/orb"
import { type AssistantHudState, getDesktop } from "@/features/desktop"
import { formatMs } from "@/libs/format"
import { cn } from "@/libs/utils"
import { PHASES, hudLine } from "../libs/hud-copy"

const EMPTY: AssistantHudState = {
  phase: "off",
  heard: "",
  answer: "",
  tools: [],
  timings: {}
}

/**
 * El HUD del asistente: una píldora pequeña abajo al centro, encima de todo.
 * Una línea (lo que oye, lo que hace o lo último que dice) y una señal viva a
 * la derecha: barras con tu voz o la suya, puntos mientras piensa. Al pasar el
 * puntero aparece la × para callarlo; tocar el orbe le habla.
 */
export function AssistantHud() {
  const [state, setState] = useState<AssistantHudState>(EMPTY)

  useEffect(() => {
    const desktop = getDesktop()
    if (!desktop) return
    const stopState = desktop.onAssistantState(setState)
    // El orbe y las barras siguen las voces aunque suenen en otra ventana.
    const stopLevels = desktop.onAssistantLevels(({ ai, user }) => {
      if (ai > 0.02) pulse("ai", ai)
      if (user > 0.02) pulse("user", user)
    })
    return () => {
      stopState()
      stopLevels()
    }
  }, [])

  const line = hudLine(state)

  return (
    <main className="quick-window flex h-dvh items-end justify-center p-3">
      <section
        aria-live="polite"
        aria-label="May-O"
        onMouseEnter={() => getDesktop()?.setHudInteractive(true)}
        onMouseLeave={() => getDesktop()?.setHudInteractive(false)}
        className="group flex h-10 max-w-full animate-summon items-center gap-2.5 rounded-full bg-popover py-1 pr-2 pl-1.5 shadow-[0_10px_28px_-10px_rgb(0_0_0/0.45),0_2px_6px_-2px_rgb(0_0_0/0.2)] dark:ring-1 dark:ring-white/8"
      >
        <button
          type="button"
          onClick={() => getDesktop()?.wakeAssistant()}
          aria-label="Hablarle a May-O"
          title="Toca para hablar o interrumpir"
          className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
        >
          <Orb
            size={28}
            state={PHASES[state.phase].orb}
          />
        </button>

        {line && (
          <p
            className={cn(
              "max-w-80 min-w-24 truncate text-[13px] leading-none",
              line.tone === "muted" && "text-muted-foreground",
              line.tone === "error" && "text-destructive"
            )}
          >
            {line.text}
          </p>
        )}

        <span className="flex h-6 shrink-0 items-center group-hover:hidden">
          <Signal state={state} />
        </span>
        <button
          type="button"
          onClick={() => getDesktop()?.sleepAssistant()}
          aria-label="Callar y cerrar"
          className="hidden size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors group-hover:grid hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-3.5" />
        </button>
      </section>
    </main>
  )
}

/** La señal de que está trabajando, según lo que hace. */
function Signal({ state }: { state: AssistantHudState }) {
  switch (state.phase) {
    case "listening":
      return <LevelBars channel="user" />
    case "speaking":
      return <LevelBars channel="ai" />
    case "transcribing":
    case "thinking":
      return <ThinkingDots />
    case "confirming":
      return (
        <span className="pr-1 text-[11px] text-muted-foreground">sí · no</span>
      )
    default:
      return state.timings.reflex !== undefined ? (
        <span
          title="Reflejo: de tu última palabra a su primera"
          className="pr-1 text-[11px] text-muted-foreground tabular-nums"
        >
          {formatMs(state.timings.reflex)}
        </span>
      ) : null
  }
}

/** Cuatro barras finas que siguen una voz (sin volver a dibujar React). */
function LevelBars({ channel }: { channel: "ai" | "user" }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    let frame = 0
    const tick = (time: number) => {
      const level = readLevel(channel)
      bars.current.forEach((bar, index) => {
        if (!bar) return
        // Cada barra con su vaivén, para que no suban todas juntas.
        const wave = 0.55 + 0.45 * Math.sin(time / 140 + index * 1.7)
        const height = 0.22 + Math.min(1, level * 1.6) * wave * 0.78
        bar.style.transform = `scaleY(${height.toFixed(3)})`
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [channel])

  return (
    <span
      aria-hidden
      className="flex h-4 items-center gap-[3px] pr-1"
    >
      {[0, 1, 2, 3].map((index) => (
        <span
          key={index}
          ref={(node) => {
            bars.current[index] = node
          }}
          style={{ transform: "scaleY(0.22)" }}
          className="h-full w-[3px] origin-center rounded-full bg-orb"
        />
      ))}
    </span>
  )
}

/** Tres puntos que respiran en orden mientras entiende o piensa. */
function ThinkingDots() {
  return (
    <span
      aria-hidden
      className="flex items-center gap-1 pr-1.5"
    >
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          style={{ animationDelay: `${index * 160}ms` }}
          className="size-1.5 rounded-full bg-orb motion-safe:animate-pulse"
        />
      ))}
    </span>
  )
}
