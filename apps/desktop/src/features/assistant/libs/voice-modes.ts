import { z } from "zod"
import { normalize } from "./commands"

/*
 * Modos de la voz que no pasan por el modelo:
 *
 *   dictado    «Mayo, modo dictado» → cada frase se escribe en la ventana del
 *              frente hasta «fin del dictado» (o un silencio largo).
 *   disparos   una rutina que corre sola al desbloquear el equipo, en una
 *              franja de horas y días (guardado en desktop.json: es de este
 *              equipo, no de la cuenta).
 */

// --- Dictado -------------------------------------------------------------------

const DICTATION_END =
  /^(mayo )?(fin del dictado|termina el dictado|terminar el dictado|para de dictar|deja de dictar|sal del dictado|salir del dictado|ya termine|listo termine|stop dictation|end dictation)$/

/** «Fin del dictado», «para de dictar»… */
export function isDictationEnd(text: string): boolean {
  return DICTATION_END.test(normalize(text))
}

// Lo que se dice en voz alta y es un signo (whisper lo escribe como palabra).
const SPOKEN_MARKS: [RegExp, string][] = [
  [
    /,?\s*\b(punto y aparte|nueva l[ií]nea|nuevo p[aá]rrafo|new line|new paragraph)\b[,.]?\s*/gi,
    "\n"
  ],
  [/,?\s*\bpunto y seguido\b[,.]?\s*/gi, ". "],
  [/\s*\babre comillas\b\s*/gi, " «"],
  [/\s*\bcierra comillas\b/gi, "»"]
]

/**
 * Una frase dictada → el texto a escribir. Entre frases va un espacio (salvo
 * al empezar un renglón).
 */
export function dictationText(heard: string, previous: string): string {
  let text = heard.trim()
  for (const [pattern, mark] of SPOKEN_MARKS) text = text.replace(pattern, mark)
  // Sin espacios sueltos, pero el salto de línea del principio o del final se queda.
  text = text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/^[ \t]+|[ \t]+$/g, "")
  if (!text) return ""
  const joiner =
    !previous || previous.endsWith("\n") || text.startsWith("\n") ? "" : " "
  return `${joiner}${text}`
}

// --- Rutinas por contexto ------------------------------------------------------------

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export const routineTriggerSchema = z.object({
  /** Por ahora: al desbloquear el equipo (o al volver de suspensión, o al abrir May-O). */
  event: z.literal("unlock"),
  from: z.string().regex(TIME),
  to: z.string().regex(TIME),
  /** 0 = domingo … 6 = sábado; vacío = todos. */
  days: z.array(z.number().int().min(0).max(6)).max(7).default([])
})

export type RoutineTrigger = z.infer<typeof routineTriggerSchema>

/** Los disparos de cada rutina (por id) y el último día en que corrió cada una. */
export const routineTriggersSchema = z.record(
  z.string().min(1).max(64),
  routineTriggerSchema
)

/** Las rutinas que tocan ahora: en su franja, su día, y que no corrieron hoy. */
export function dueRoutines(
  triggers: Record<string, RoutineTrigger>,
  lastRun: Record<string, string>,
  now: Date
): string[] {
  const today = localDay(now)
  const minutes = now.getHours() * 60 + now.getMinutes()
  return Object.entries(triggers)
    .filter(([id, trigger]) => {
      if (lastRun[id] === today) return false
      if (trigger.days.length && !trigger.days.includes(now.getDay()))
        return false
      const from = toMinutes(trigger.from)
      const to = toMinutes(trigger.to)
      // Una franja que cruza la medianoche (22:00 → 02:00) también vale.
      return from <= to
        ? minutes >= from && minutes <= to
        : minutes >= from || minutes <= to
    })
    .map(([id]) => id)
}

/** AAAA-MM-DD en la hora local. */
export function localDay(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function toMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number)
  return hours * 60 + minutes
}
