import { computeInsights, formatInsights } from "@may-o/agent"
import { cliStore } from "./session"

/** `mayo insights [días]`: cómo se ha usado mayo en este equipo (por defecto, 30 días). */
export function insightsCommand(days?: string): number {
  const value = days ? Number(days) : 30
  if (!(value > 0)) {
    process.stderr.write("Los días van en número: mayo insights 7\n")
    return 1
  }
  process.stdout.write(
    `${formatInsights(computeInsights(cliStore(), { days: value }))}\n`
  )
  return 0
}
