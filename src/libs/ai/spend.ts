// Copiado de may-o/src/libs/ai/spend.ts (scripts/sync-shared.mjs). No editar aquí.
import { SITE } from "@/config/site"
import { PROVIDERS, findProvider, parseModelId } from "@/libs/ai/providers"
import { formatCost } from "@/libs/format"

/*
 * Los límites de gasto: cuánto se puede gastar al mes, en total o con un
 * proveedor. Lo usan el servidor (para avisar o frenar) y la pestaña Uso.
 */

/** "all" = todo lo del mes; si no, el id del proveedor ("openai"…). */
export type SpendScope = string

export interface SpendLimit {
  scope: SpendScope
  /** En dólares. */
  amount: number
}

/** Un límite con lo gastado este mes; `percent` va de 0 a 1 (o más). */
export interface SpendStatus extends SpendLimit {
  spent: number
  percent: number
}

/** Lo gastado este mes (total en "all" y por proveedor) y cada límite. */
export interface MonthSpend {
  spent: Record<SpendScope, number>
  statuses: SpendStatus[]
}

export const ALL_SCOPE = "all"

/** Los proveedores que cobran: los únicos que llevan límite propio. */
export const PAID_PROVIDERS = PROVIDERS.filter(
  (provider) => provider.kind === "gateway" || provider.kind === "cloud"
)

/** Los modelos gratis y los locales no gastan: nunca se frenan. */
export function isFreeModel(model: string): boolean {
  const { source, modelId } = parseModelId(model)
  if (findProvider(source)?.kind === "local") return true
  return (
    source === "openrouter" &&
    (modelId.endsWith(":free") || modelId === "openrouter/free")
  )
}

/** Lo gastado por modelo → lo gastado en total ("all") y por proveedor. */
export function spendByScope(
  rows: { model: string; cost: number }[]
): Record<SpendScope, number> {
  const spent: Record<SpendScope, number> = { [ALL_SCOPE]: 0 }
  for (const row of rows) {
    const cost = Number(row.cost) || 0
    const { source } = parseModelId(row.model)
    spent[ALL_SCOPE] += cost
    spent[source] = (spent[source] ?? 0) + cost
  }
  return spent
}

export function spendStatuses(
  limits: SpendLimit[],
  spent: Record<SpendScope, number>
): SpendStatus[] {
  return limits.map((limit) => {
    const used = spent[limit.scope] ?? 0
    return { ...limit, spent: used, percent: used / limit.amount }
  })
}

/**
 * Qué pasa al usar un modelo: frenado si algún límite que lo toca llegó al
 * 100%, aviso desde `SITE.limits.spend.warnAt`. Cuenta el más lleno.
 */
export function checkSpend(
  statuses: SpendStatus[],
  model: string
): { blocked?: SpendStatus; warning?: SpendStatus } {
  if (isFreeModel(model)) return {}

  const { source } = parseModelId(model)
  const fullest = statuses
    .filter((status) => status.scope === ALL_SCOPE || status.scope === source)
    .sort((a, b) => b.percent - a.percent)[0]

  if (!fullest) return {}
  if (fullest.percent >= 1) return { blocked: fullest }
  if (fullest.percent >= SITE.limits.spend.warnAt) return { warning: fullest }
  return {}
}

/** "tu límite mensual" o "tu límite de OpenAI". */
export function scopeLabel(scope: SpendScope): string {
  if (scope === ALL_SCOPE) return "tu límite mensual"
  return `tu límite de ${findProvider(scope)?.name ?? scope}`
}

export function blockedMessage(status: SpendStatus): string {
  return `Llegaste a ${scopeLabel(status.scope)} (${formatCost(status.amount)}). Usa un modelo gratis o sube el límite en Configuración → Uso.`
}

export function warningMessage(status: SpendStatus): string {
  return `Llevas ${Math.floor(status.percent * 100)}% de ${scopeLabel(status.scope)}: ${formatCost(status.spent)} de ${formatCost(status.amount)}.`
}

/** El inicio del mes en curso en esa zona horaria (ISO), para sumar lo gastado. */
export function monthStart(
  now = new Date(),
  timeZone: string = SITE.site.timezone
): string {
  const { year, month } = zonedParts(now, timeZone)
  const guess = Date.UTC(year, month - 1, 1)
  // La hora de esa zona cuando en UTC es medianoche: la diferencia es su desfase.
  const local = zonedParts(new Date(guess), timeZone)
  const offset =
    Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute) -
    guess
  return new Date(guess - offset).toISOString()
}

/** "1 de noviembre": cuando empieza el mes siguiente (y se reinician los límites). */
export function nextMonthLabel(
  now = new Date(),
  timeZone: string = SITE.site.timezone
): string {
  const { year, month } = zonedParts(now, timeZone)
  const next = new Intl.DateTimeFormat(SITE.site.locale, {
    month: "long",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month, 1)))
  return `1 de ${next}`
}

function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23"
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value)
  return {
    year: part("year"),
    month: part("month"),
    day: part("day"),
    hour: part("hour"),
    minute: part("minute")
  }
}
