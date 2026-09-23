/** Marcas de tiempo (ms) de una respuesta, tomadas en el navegador. */
export interface Timeline {
  startedAt: number
  /** Primer token de razonamiento (`null` si el modelo no razonó). */
  reasoningAt: number | null
  /** Primera palabra de la respuesta. */
  textAt: number | null
  finishedAt: number | null
}

export type Phase = "waiting" | "reasoning" | "responding" | "finished"

/** Cuánto duró cada fase hasta `now` (o hasta el final, si ya terminó). */
export interface Phases {
  phase: Phase
  /** Desde el inicio hasta el primer token. */
  waitingMs: number
  reasoningMs: number
  respondingMs: number
  totalMs: number
  /** Desde el inicio hasta el primer token; `null` si aún no llega. */
  firstTokenMs: number | null
}

/** Una respuesta que empieza ahora. */
export function startTimeline(now: number): Timeline {
  return { startedAt: now, reasoningAt: null, textAt: null, finishedAt: null }
}

/**
 * Marca lo que acaba de pasar: el primer razonamiento, la primera palabra o
 * el final. Cada marca se pone una sola vez.
 */
export function advanceTimeline(
  timeline: Timeline,
  now: number,
  seen: { reasoning: boolean; text: boolean; finished: boolean }
): Timeline {
  if (timeline.finishedAt !== null) return timeline
  return {
    ...timeline,
    reasoningAt:
      timeline.reasoningAt ?? (seen.reasoning && !timeline.textAt ? now : null),
    textAt: timeline.textAt ?? (seen.text ? now : null),
    finishedAt: seen.finished ? now : null
  }
}

/** Las fases de una respuesta vistas en `now`. */
export function measurePhases(timeline: Timeline, now: number): Phases {
  const end = timeline.finishedAt ?? now
  const { startedAt, reasoningAt, textAt } = timeline
  const firstTokenAt = reasoningAt ?? textAt

  return {
    phase: currentPhase(timeline),
    waitingMs: (firstTokenAt ?? end) - startedAt,
    reasoningMs: reasoningAt === null ? 0 : (textAt ?? end) - reasoningAt,
    respondingMs: textAt === null ? 0 : end - textAt,
    totalMs: end - startedAt,
    firstTokenMs: firstTokenAt === null ? null : firstTokenAt - startedAt
  }
}

function currentPhase(timeline: Timeline): Phase {
  if (timeline.finishedAt !== null) return "finished"
  if (timeline.textAt !== null) return "responding"
  if (timeline.reasoningAt !== null) return "reasoning"
  return "waiting"
}
