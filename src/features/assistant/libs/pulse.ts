import { SITE } from "@/config/site"
import { normalize } from "./commands"

/*
 * Pulso: las métricas propias del asistente, calculadas de voice_turns.
 *
 * - Reflejo: cuánto pasa desde que dejas de hablar hasta oír la respuesta
 *   (p50 y p90) y en qué se va (entender, pensar, voz).
 * - Tiempo devuelto: lo que habrías tardado tú (estimado por acción).
 * - Autonomía: de lo que pediste, cuánto resolvió actuando (no solo hablando).
 * - Oído fino: despertares sin pedido (falsos) y cancelaciones.
 * - Ritmo: a qué hora y qué día le hablas, y la racha de días seguidos.
 */

export interface PulseTurn {
  created_at: string
  source: string
  outcome: string
  phrase: string
  understand_ms: number | null
  think_ms: number | null
  voice_ms: number | null
  reflex_ms: number | null
  tools: string[]
  actions_ok: number
  actions_failed: number
}

export interface Pulse {
  turns: number
  answered: number
  reflex: {
    p50: number | null
    p90: number | null
    /** Medianas de cada parte. */
    understand: number | null
    think: number | null
    voice: number | null
  }
  /** Minutos que el asistente te ahorró. */
  minutesReturned: number
  /** 0 a 1: respuestas en las que hizo algo (herramientas sin fallar). */
  autonomy: number | null
  actionsOk: number
  actionsFailed: number
  falseWakes: number
  cancelled: number
  /** heat[día 0=lunes][hora 0-23]: cuántos turnos. */
  heat: number[][]
  streakDays: number
  activeDays: number
  topTools: { name: string; count: number }[]
  topPhrases: { phrase: string; count: number }[]
  /** Por día (los últimos `SITE.assistant.pulseDays`), para la tendencia. */
  daily: { day: string; turns: number; reflex: number | null }[]
}

export function buildPulse(rows: PulseTurn[], today = new Date()): Pulse {
  const answered = rows.filter((row) => row.outcome === "answered")
  const reflexes = answered.map((row) => row.reflex_ms).filter(isNumber)
  const median = (key: "understand_ms" | "think_ms" | "voice_ms") =>
    percentile(answered.map((row) => row[key]).filter(isNumber), 0.5)

  const acted = answered.filter(
    (row) =>
      (row.tools.length > 0 || row.actions_ok > 0) && row.actions_failed === 0
  )

  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  const days = new Set<string>()
  const tools = new Map<string, number>()
  const phrases = new Map<string, number>()
  const perDay = new Map<string, { turns: number; reflexes: number[] }>()

  for (const row of rows) {
    const date = new Date(row.created_at)
    const day = localDay(date)
    heat[(date.getDay() + 6) % 7][date.getHours()] += 1
    if (row.outcome === "answered") days.add(day)
    for (const tool of row.tools) tools.set(tool, (tools.get(tool) ?? 0) + 1)
    if (row.phrase && row.outcome === "answered") {
      const key = normalize(row.phrase).split(" ").slice(0, 4).join(" ")
      if (key) phrases.set(key, (phrases.get(key) ?? 0) + 1)
    }
    const bucket = perDay.get(day) ?? { turns: 0, reflexes: [] }
    bucket.turns += 1
    if (row.outcome === "answered" && isNumber(row.reflex_ms)) {
      bucket.reflexes.push(row.reflex_ms)
    }
    perDay.set(day, bucket)
  }

  return {
    turns: rows.length,
    answered: answered.length,
    reflex: {
      p50: percentile(reflexes, 0.5),
      p90: percentile(reflexes, 0.9),
      understand: median("understand_ms"),
      think: median("think_ms"),
      voice: median("voice_ms")
    },
    minutesReturned: Math.round(
      answered.reduce((sum, row) => sum + savedSeconds(row), 0) / 60
    ),
    autonomy: answered.length ? acted.length / answered.length : null,
    actionsOk: rows.reduce((sum, row) => sum + row.actions_ok, 0),
    actionsFailed: rows.reduce((sum, row) => sum + row.actions_failed, 0),
    falseWakes: rows.filter(
      (row) => row.outcome === "no_speech" && row.source === "wake"
    ).length,
    cancelled: rows.filter((row) => row.outcome === "cancelled").length,
    heat,
    streakDays: streak(days, today),
    activeDays: days.size,
    topTools: top(tools, 6).map(([name, count]) => ({ name, count })),
    topPhrases: top(phrases, 5).map(([phrase, count]) => ({ phrase, count })),
    daily: lastDays(today, SITE.assistant.pulseDays).map((day) => {
      const bucket = perDay.get(day)
      return {
        day,
        turns: bucket?.turns ?? 0,
        reflex: bucket ? percentile(bucket.reflexes, 0.5) : null
      }
    })
  }
}

/** Lo que habrías tardado tú en ese turno (segundos). */
export function savedSeconds(
  row: Pick<PulseTurn, "tools" | "outcome">
): number {
  if (row.outcome !== "answered") return 0
  const table = SITE.assistant.savingsSeconds
  const tools = row.tools.reduce(
    (sum, tool) =>
      sum + (table[tool] ?? (tool.includes("__") ? table.connector : 0)),
    0
  )
  return tools || table.answer
}

export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(p * sorted.length) - 1)
  )
  return sorted[index]
}

/** AAAA-MM-DD en la hora local. */
export function localDay(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Días seguidos hablándole, hasta hoy (o ayer, si hoy aún no). */
function streak(days: Set<string>, today: Date) {
  const cursor = new Date(today)
  if (!days.has(localDay(cursor))) cursor.setDate(cursor.getDate() - 1)
  let count = 0
  while (days.has(localDay(cursor))) {
    count += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return count
}

function lastDays(today: Date, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(today)
    date.setDate(date.getDate() - (count - 1 - index))
    return localDay(date)
  })
}

function top<T>(counts: Map<T, number>, limit: number) {
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit)
}

function isNumber(value: number | null): value is number {
  return typeof value === "number"
}
