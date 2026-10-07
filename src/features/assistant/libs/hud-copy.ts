import type { OrbState } from "@/components/orb"
import type { AssistantHudState, AssistantPhase } from "@/features/desktop"

/** Lo que dice el HUD y cómo se mueve el orbe en cada momento. */
export const PHASES: Record<AssistantPhase, { label: string; orb: OrbState }> =
  {
    off: { label: "Listo", orb: "asleep" },
    armed: { label: "Listo", orb: "idle" },
    listening: { label: "Te escucho", orb: "listening" },
    transcribing: { label: "Entendiendo…", orb: "thinking" },
    thinking: { label: "Pensando…", orb: "thinking" },
    speaking: { label: "Hablando", orb: "speaking" },
    confirming: { label: "¿Confirmas?", orb: "listening" },
    error: { label: "Algo falló", orb: "asleep" }
  }

/** Las tres partes del reflejo (Pulso), en el orden en que pasan. */
export const STAGES = [
  { key: "understand", label: "Oído" },
  { key: "think", label: "Mente" },
  { key: "voice", label: "Voz" }
] as const

export interface HudLine {
  text: string
  tone: "ink" | "muted" | "error"
}

/**
 * La única línea de la píldora: lo que oyó, lo que está haciendo o el error.
 * Mientras habla (y al terminar) no hay texto: la respuesta se oye, y en una
 * línea saldría cortada; basta el orbe con sus barras. `null` = sin línea.
 */
export function hudLine(state: AssistantHudState): HudLine | null {
  const { phase, heard, answer, tools } = state
  const running = tools.findLast((tool) => tool.state === "running")

  if (phase === "error") {
    return { text: state.error || PHASES.error.label, tone: "error" }
  }
  if (phase === "listening") {
    return heard && heard !== "…"
      ? { text: heard, tone: "ink" }
      : { text: PHASES.listening.label, tone: "muted" }
  }
  // La pregunta de un permiso sí se lee: hay que contestarla.
  if (phase === "confirming") return { text: answer, tone: "ink" }
  if (phase === "speaking") return null
  if (running) return { text: running.label, tone: "ink" }
  if (phase === "transcribing" || phase === "thinking") {
    return { text: PHASES[phase].label, tone: "muted" }
  }
  return null
}
