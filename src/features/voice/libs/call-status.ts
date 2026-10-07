// Copiado de may-o/src/features/voice/libs/call-status.ts (scripts/sync-shared.mjs). No editar aquí.
import type { OrbState } from "@/components/orb"

export interface CallStatus {
  orb: OrbState
  label: string
  caption: string
  tone: "error" | "heard" | "muted"
}

/** Qué muestra la llamada en cada momento: estado del orbe y dos líneas de texto. */
export function callStatus(state: {
  supported: boolean
  micError: string
  heard: string
  busy: boolean
  speaking: boolean
  muted: boolean
  ready: boolean
}): CallStatus {
  if (!state.supported) {
    return {
      orb: "asleep",
      label: "Tu navegador no reconoce la voz",
      caption: "El modo voz funciona en Chrome y Edge.",
      tone: "muted"
    }
  }
  if (state.micError) {
    return {
      orb: "asleep",
      label: "No te puedo escuchar",
      caption: state.micError,
      tone: "error"
    }
  }
  if (state.heard) {
    return {
      orb: "listening",
      label: "Te escucho",
      caption: state.heard,
      tone: "heard"
    }
  }
  if (state.speaking) {
    return {
      orb: "speaking",
      label: "Hablando…",
      caption: state.muted
        ? "Toca la esfera para callarla."
        : "Habla o toca la esfera para interrumpir.",
      tone: "muted"
    }
  }
  if (state.busy) {
    return {
      orb: "thinking",
      label: "Pensando…",
      caption: "Habla para interrumpir.",
      tone: "muted"
    }
  }
  if (state.muted) {
    return {
      orb: "asleep",
      label: "Micrófono en pausa",
      caption: "Actívalo cuando quieras seguir.",
      tone: "muted"
    }
  }
  if (state.ready) {
    return {
      orb: "listening",
      label: "Te escucho",
      caption: "Habla cuando quieras.",
      tone: "muted"
    }
  }
  return {
    orb: "idle",
    label: "Conectando el micrófono…",
    caption: "",
    tone: "muted"
  }
}
