// Copiado de may-o/src/libs/ai/spend.ts (scripts/sync-shared.mjs). No editar aquí.
import { SITE } from "@/config/site"
import { PROVIDERS, findProvider } from "@/libs/ai/providers"

/*
 * Los límites de gasto: cuánto se puede gastar al mes, en total o con un
 * proveedor. May-O Server los aplica; aquí solo los muestra la pestaña Uso.
 */

/** "all" = todo lo del mes; si no, el id del proveedor ("openai"…). */
export type SpendScope = string

interface SpendLimit {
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

/** "tu límite mensual" o "tu límite de OpenAI". */
export function scopeLabel(scope: SpendScope): string {
  if (scope === ALL_SCOPE) return "tu límite mensual"
  return `tu límite de ${findProvider(scope)?.name ?? scope}`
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
