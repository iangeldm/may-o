// Copiado de may-o/src/libs/format.ts (scripts/sync-shared.mjs). No editar aquí.
// Cómo se muestran los tokens, el costo, los tamaños y las fechas en toda la app.

/** 950 → "950", 1250 → "1.3k", 12400 → "12k", 1048576 → "1M". */
export function formatTokens(tokens: number): string {
  if (tokens < 1000) return String(tokens)
  if (tokens >= 1_000_000) return `${oneDecimal(tokens / 1_000_000)}M`

  const thousands = tokens / 1000
  if (thousands < 10) return `${oneDecimal(thousands)}k`
  return `${Math.round(thousands)}k`
}

/** 0 → "$0.00", 0.0034 → "$0.0034", 1.5 → "$1.50". */
export function formatCost(cost: number): string {
  if (cost > 0 && cost < 0.01) return `$${cost.toFixed(4)}`
  return `$${cost.toFixed(2)}`
}

/** 850 → "850 ms", 2400 → "2.4 s". */
export function formatMs(ms: number | null): string {
  if (ms === null) return "—"
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(1)} s`
}

/** 42.37 → "42.4 tok/s". */
export function formatSpeed(tokensPerSecond: number | null): string {
  if (tokensPerSecond === null) return "—"
  return `${tokensPerSecond.toFixed(1)} tok/s`
}

/** (1, "skill", "skills") → "1 skill"; (3, …) → "3 skills". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/** 900 → "900 B", 20480 → "20 KB", 3145728 → "3 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${oneDecimal(bytes / (1024 * 1024))} MB`
}

/** Hoy "3:05 p. m."; este año "17 sept"; antes "17 sept 2025". */
export function formatShortDate(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const sameDay = date.toDateString() === now.toDateString()
  if (sameDay) {
    return new Intl.DateTimeFormat("es-CO", {
      hour: "numeric",
      minute: "2-digit"
    }).format(date)
  }
  const sameYear = date.getFullYear() === now.getFullYear()
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric"
  })
    .format(date)
    .replaceAll(" de ", " ")
    .replace(".", "")
}

/** "hace 5 minutos", "ayer", "hace 3 semanas"… (en español). */
export function formatRelativeDate(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
  const format = new Intl.RelativeTimeFormat("es", { numeric: "auto" })

  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size || unit === "second") {
      return format.format(Math.round(seconds / size), unit)
    }
  }
  return format.format(0, "second")
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 60 * 60 * 24 * 365],
  ["month", 60 * 60 * 24 * 30],
  ["week", 60 * 60 * 24 * 7],
  ["day", 60 * 60 * 24],
  ["hour", 60 * 60],
  ["minute", 60],
  ["second", 1]
]

/** 1.25 → "1.3", 2.0 → "2". */
function oneDecimal(value: number): string {
  return value.toFixed(1).replace(/\.0$/, "")
}
