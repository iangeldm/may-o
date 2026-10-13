/*
 * Cuándo corre un trabajo programado. Tres formas (el modelo traduce el
 * lenguaje natural de la persona a una de ellas):
 *
 *   cron      "0 8 * * 1"      (minuto hora día-del-mes mes día-de-la-semana)
 *   cada      "every 30m", "every 2h", "every 1d"
 *   una vez   "2026-10-12T09:00" (hora local)
 */

export type ScheduleKind = "cron" | "every" | "once"

export interface ParsedSchedule {
  kind: ScheduleKind
  expression: string
  /** Para mostrar ("cada 30 minutos", "lunes a las 8:00"…). */
  label: string
}

export class ScheduleError extends Error {
  override name = "ToolError"
}

const EVERY = /^(?:every|cada)\s*(\d+)\s*(m|min|minutos?|h|horas?|d|d[ií]as?)$/i
const DAYS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado"
]

export function parseSchedule(raw: string): ParsedSchedule {
  const text = raw.trim()
  const every = text.match(EVERY)
  if (every) {
    const amount = Number(every[1])
    const unit = every[2][0].toLowerCase()
    if (amount < 1) throw new ScheduleError("El intervalo debe ser de 1 o más.")
    if (unit === "m" && amount < 5) {
      throw new ScheduleError("El intervalo mínimo es de 5 minutos.")
    }
    const word = unit === "m" ? "minutos" : unit === "h" ? "horas" : "días"
    return {
      kind: "every",
      expression: `every ${amount}${unit}`,
      label: `cada ${amount} ${word}`
    }
  }
  if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2})?$/.test(text)) {
    const date = new Date(text.replace(" ", "T"))
    if (Number.isNaN(date.getTime())) {
      throw new ScheduleError("La fecha no es válida.")
    }
    return {
      kind: "once",
      expression: date.toISOString(),
      label: `una vez, el ${date.toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short" })}`
    }
  }
  const fields = text.split(/\s+/)
  if (fields.length === 5) {
    fields.forEach((field, index) => parseField(field, RANGES[index]))
    return { kind: "cron", expression: text, label: cronLabel(fields) }
  }
  throw new ScheduleError(
    'No entendí el horario. Usa cron ("0 8 * * 1"), "every 30m" / "every 2h" / "every 1d" o una fecha "2026-10-12T09:00".'
  )
}

/** La próxima vez después de `from` (o `null` si ya no corre más). */
export function nextRun(
  schedule: ParsedSchedule,
  from: Date,
  lastRun?: Date
): Date | null {
  if (schedule.kind === "once") {
    const at = new Date(schedule.expression)
    return lastRun ? null : at
  }
  if (schedule.kind === "every") {
    const match = schedule.expression.match(/every (\d+)([mhd])/)
    if (!match) return null
    const unit = { m: 60_000, h: 3_600_000, d: 86_400_000 }[
      match[2] as "m" | "h" | "d"
    ]
    const base = lastRun ?? from
    return new Date(base.getTime() + Number(match[1]) * unit)
  }
  const [minutes, hours, days, months, weekdays] = schedule.expression
    .split(/\s+/)
    .map((field, index) => parseField(field, RANGES[index]))
  const date = new Date(from)
  date.setSeconds(0, 0)
  date.setMinutes(date.getMinutes() + 1)
  // Minuto a minuto, hasta un año: suficiente y simple.
  for (let i = 0; i < 366 * 24 * 60; i++) {
    const dayMatches =
      days.size === 31 || weekdays.size === 7
        ? days.has(date.getDate()) && weekdays.has(date.getDay())
        : days.has(date.getDate()) || weekdays.has(date.getDay())
    if (
      minutes.has(date.getMinutes()) &&
      hours.has(date.getHours()) &&
      months.has(date.getMonth() + 1) &&
      dayMatches
    ) {
      return date
    }
    date.setMinutes(date.getMinutes() + 1)
  }
  return null
}

const RANGES: [number, number][] = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 6]
]

function parseField(field: string, [min, max]: [number, number]): Set<number> {
  const values = new Set<number>()
  for (const part of field.split(",")) {
    const [range, stepText] = part.split("/")
    const step = stepText ? Number(stepText) : 1
    let from = min
    let to = max
    if (range !== "*") {
      const [a, b] = range.split("-").map(Number)
      from = a
      to = Number.isNaN(b) || b === undefined ? (stepText ? max : a) : b
    }
    if (
      [from, to, step].some((value) => Number.isNaN(value)) ||
      from < min ||
      to > max + (max === 6 ? 1 : 0) ||
      step < 1
    ) {
      throw new ScheduleError(`El campo de cron «${field}» no es válido.`)
    }
    for (let value = from; value <= to; value += step) {
      values.add(max === 6 && value === 7 ? 0 : value)
    }
  }
  return values
}

function cronLabel([minute, hour, day, month, weekday]: string[]) {
  const time =
    /^\d+$/.test(minute) && /^\d+$/.test(hour)
      ? `a las ${hour}:${minute.padStart(2, "0")}`
      : `(${minute} ${hour})`
  if (day === "*" && month === "*" && weekday === "*") return `cada día ${time}`
  if (day === "*" && month === "*" && /^[\d,-]+$/.test(weekday)) {
    const names = [...parseField(weekday, [0, 6])].map((value) => DAYS[value])
    return `${names.join(", ")} ${time}`
  }
  return `cron ${[minute, hour, day, month, weekday].join(" ")}`
}
