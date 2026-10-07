import type { AssistantTimings } from "@/features/desktop"

/*
 * El cronómetro de un turno de voz: cuándo dejaste de hablar, cuándo tuvo el
 * texto, la primera palabra y el primer sonido. De aquí salen la cinta de
 * latencia del HUD y lo que se guarda para Pulso.
 */

export type TurnSource = "wake" | "hotkey" | "followup" | "briefing" | "routine"
export type TurnOutcome = "answered" | "no_speech" | "cancelled" | "error"

/** Lo que se guarda de cada turno (tabla voice_turns). */
export interface VoiceTurnRecord {
  source: TurnSource
  outcome: TurnOutcome
  /** Las primeras palabras de lo que pediste (para "lo que más pides"). */
  phrase: string
  understandMs: number | null
  thinkMs: number | null
  voiceMs: number | null
  reflexMs: number | null
  tools: string[]
  actionsOk: number
  actionsFailed: number
  answerChars: number
  /** La rutina que se disparó (si fue una). */
  routineId: string | null
  /** Se preguntó al modelo (hay conversación guardada). */
  sent: boolean
}

export interface TurnClock {
  speechEnded: (at?: number) => void
  transcribed: (text: string) => void
  firstToken: () => void
  firstAudio: () => void
  tool: (name: string) => void
  action: (ok: boolean) => void
  noSpeech: () => void
  cancelled: () => void
  failed: () => void
  routine: (id: string) => void
  sent: () => void
  finish: (answerChars: number) => void
  isFinished: () => boolean
  timings: () => AssistantTimings
  record: () => VoiceTurnRecord
}

const PHRASE_CHARS = 120

export function createTurnClock(
  source: TurnSource,
  now: () => number = () => performance.now()
): TurnClock {
  let speechEnd: number | null = null
  let text: number | null = null
  let token: number | null = null
  let audio: number | null = null
  let phrase = ""
  let outcome: TurnOutcome = "answered"
  let finished = false
  let answerChars = 0
  let actionsOk = 0
  let actionsFailed = 0
  let routineId: string | null = null
  let sent = false
  const tools = new Set<string>()

  // Sin habla (resumen del día) el reloj empieza al pedir.
  if (source === "briefing") {
    speechEnd = now()
    text = speechEnd
  }

  const span = (from: number | null, to: number | null) =>
    from !== null && to !== null ? Math.round(to - from) : null

  function timings(): AssistantTimings {
    return {
      understand: span(speechEnd, text) ?? undefined,
      think: span(text, token) ?? undefined,
      voice: span(token, audio) ?? undefined,
      reflex: span(speechEnd, audio) ?? undefined
    }
  }

  return {
    speechEnded: (at) => {
      speechEnd = at ?? now()
    },
    transcribed: (value) => {
      text = now()
      phrase = value.slice(0, PHRASE_CHARS)
    },
    firstToken: () => {
      token ??= now()
    },
    firstAudio: () => {
      audio ??= now()
    },
    tool: (name) => tools.add(name),
    action: (ok) => {
      if (ok) actionsOk += 1
      else actionsFailed += 1
    },
    noSpeech: () => {
      outcome = "no_speech"
    },
    cancelled: () => {
      outcome = "cancelled"
    },
    failed: () => {
      outcome = "error"
    },
    routine: (id) => {
      routineId = id
    },
    sent: () => {
      sent = true
    },
    finish: (chars) => {
      finished = true
      answerChars = chars
    },
    isFinished: () => finished,
    timings,
    record: () => {
      const spans = timings()
      return {
        source,
        outcome,
        phrase,
        understandMs: spans.understand ?? null,
        thinkMs: spans.think ?? null,
        voiceMs: spans.voice ?? null,
        reflexMs: spans.reflex ?? null,
        tools: [...tools],
        actionsOk,
        actionsFailed,
        answerChars,
        routineId,
        sent
      }
    }
  }
}
