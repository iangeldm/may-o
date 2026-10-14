// Ideas de hermes-agent (MIT, © 2025 Nous Research): agent/tool_guardrails.py,
// agent/iteration_budget.py y agent/repetition_guard.py.
import { AGENT_CONFIG } from "../config"

/*
 * Las guardas de un turno: que el agente no se quede dando vueltas.
 *
 *   doom loop        la misma llamada (herramienta + argumentos) 3 veces seguidas → pregunta
 *   ciclo A-B-A-B    un patrón de período ≤ 4 repetido → aviso; si sigue, se detiene
 *   resultado igual  la misma salida grande otra vez → "igual que el resultado anterior"
 *   presupuesto      al 80% de los pasos, aviso; el último paso va sin herramientas
 *   texto repetido   la respuesta repite el mismo bloque 4+ veces → se detiene
 *   rechazos         3 permisos rechazados en un turno → para y pregunta
 */

const LIMITS = AGENT_CONFIG.guards

/** Un paso como lo ve la guarda (sale de los `steps` del AI SDK). */
export interface GuardStep {
  toolCalls: { toolName: string; input: unknown }[]
  text: string
}

export class TurnGuards {
  private calls: string[] = []
  private results = new Map<string, string>()
  /** Ya se avisó del ciclo: si sigue, se detiene. */
  private warnedCycle = false

  constructor(
    readonly maxSteps: number,
    /** Rechazos de permisos que ya hubo en este turno. */
    readonly denials = 0
  ) {}

  /**
   * Anota una llamada (desde `needsApproval`, antes de correr). Devuelve
   * cuántas veces seguidas se repitió igual, contando esta.
   */
  noteCall(toolName: string, input: unknown): number {
    const signature = `${toolName}:${stableJson(input)}`
    this.calls.push(signature)
    let repeats = 0
    for (let i = this.calls.length - 1; i >= 0; i--) {
      if (this.calls[i] !== signature) break
      repeats += 1
    }
    return repeats
  }

  /** ¿Es un doom loop? (la llamada número `doomRepeats` igual). */
  isDoomLoop(repeats: number) {
    return repeats >= LIMITS.doomRepeats
  }

  /** La misma salida grande de la misma herramienta → aviso corto en su lugar. */
  dedupeResult(toolName: string, output: unknown): unknown {
    const text = typeof output === "string" ? output : stableJson(output)
    if (text.length < LIMITS.repeatedResultChars) return output
    const previous = this.results.get(toolName)
    this.results.set(toolName, text)
    if (previous !== text) return output
    return {
      igualQueAntes: true,
      nota: "Igual que el resultado anterior de esta herramienta: no cambió nada. No la repitas; usa lo que ya sabes o prueba otro enfoque."
    }
  }

  /** Recordatorios para el próximo paso (van al final, no al system prompt). */
  reminders(stepNumber: number, steps: GuardStep[]): string[] {
    const notes: string[] = []
    const used = stepNumber
    if (used >= this.maxSteps - 1) {
      notes.push(
        "Este es tu último paso: las herramientas están apagadas. Responde solo con texto: resume qué hiciste, qué quedó pendiente y qué propones."
      )
    } else if (used >= Math.floor(this.maxSteps * LIMITS.budgetWarnRatio)) {
      notes.push(
        `Llevas ${used} de ${this.maxSteps} pasos. Ve cerrando: termina lo esencial y deja un resumen.`
      )
    }
    if (this.cyclePeriod(steps) && !this.warnedCycle) {
      this.warnedCycle = true
      notes.push(
        "Estás repitiendo el mismo patrón de acciones sin avanzar. Cambia de enfoque o explica a la persona qué te bloquea."
      )
    }
    if (this.denials >= LIMITS.denialLimit) {
      notes.push(
        "La persona rechazó varios permisos en este turno: parece que vas por mal camino. No intentes más acciones; pregúntale en una frase qué prefiere."
      )
    }
    return notes
  }

  /** ¿Hay que apagar las herramientas en el próximo paso? */
  toolsOff(stepNumber: number) {
    return stepNumber >= this.maxSteps - 1 || this.denials >= LIMITS.denialLimit
  }

  /** Por qué detener el turno ahora (o `null` para seguir). */
  stopReason(steps: GuardStep[]): string | null {
    if (this.warnedCycle && this.cyclePeriod(steps, 3)) {
      return "ciclo de acciones repetidas"
    }
    const last = steps.at(-1)
    if (last && hasRunawayText(last.text)) return "texto repetido"
    return null
  }

  /** Período (2..4) de un patrón que se repite `times` veces al final, o 0. */
  private cyclePeriod(steps: GuardStep[], times = 2): number {
    const sequence = steps.flatMap((step) =>
      step.toolCalls.map((call) => `${call.toolName}:${stableJson(call.input)}`)
    )
    for (let period = 2; period <= LIMITS.cyclePeriod; period++) {
      const size = period * times
      if (sequence.length < size) continue
      const tail = sequence.slice(-size)
      const unit = tail.slice(0, period)
      if (new Set(unit).size < 2) continue
      if (tail.every((item, index) => item === unit[index % period])) {
        return period
      }
    }
    return 0
  }
}

/** ¿La respuesta se quedó repitiendo el mismo bloque? */
export function hasRunawayText(text: string): boolean {
  if (text.length < 400) return false
  const tail = text.slice(-4000)
  // Un bloque de 20 a 300 caracteres repetido al menos 4 veces al final (y 240+ en total).
  for (let size = 20; size <= 300; size++) {
    const span = size * Math.max(4, Math.ceil(240 / size))
    if (tail.length < span) break
    const unit = tail.slice(-size)
    if (!unit.trim()) continue
    if (tail.slice(-span) === unit.repeat(span / size)) return true
  }
  return false
}

/** JSON con las llaves ordenadas (para comparar argumentos). */
export function stableJson(value: unknown): string {
  try {
    return JSON.stringify(value, (_key, item: unknown) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? Object.fromEntries(
            Object.entries(item as Record<string, unknown>).sort(([a], [b]) =>
              a.localeCompare(b)
            )
          )
        : item
    )
  } catch {
    return String(value)
  }
}
