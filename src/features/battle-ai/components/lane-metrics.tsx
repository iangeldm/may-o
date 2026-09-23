import type { ReactNode } from "react"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip"
import { formatCost, formatTokens } from "@/libs/format"
import { formatMs, formatSpeed } from "../libs/metrics"
import type { Phases } from "../libs/timeline"
import type { MetricKey } from "../types"

interface LaneMetricsProps {
  phases: Phases | null
  inputTokens: number | null
  /** Exactos al terminar; aproximados mientras escribe. */
  outputTokens: number | null
  tokensPerSecond: number | null
  /** `undefined` = aún no hay costo; `null` = el proveedor no lo informa. */
  cost: number | null | undefined
  /** Aún escribe: tokens y velocidad llevan "~". */
  estimated: boolean
  /** Las métricas que ganó en la ronda. */
  wins: MetricKey[]
}

/**
 * El marcador de un modelo: tres cifras grandes (tiempo total, primer token
 * y velocidad; la mejor de la ronda lleva "Mejor") y debajo una línea con
 * razonamiento, tokens y costo. Cada cifra explica qué es al pasar el mouse
 * o con el teclado.
 */
export function LaneMetrics({
  phases,
  inputTokens,
  outputTokens,
  tokensPerSecond,
  cost,
  estimated,
  wins
}: LaneMetricsProps) {
  const approx = estimated ? "~" : ""
  const details = [
    ...(phases?.reasoningMs
      ? [
          {
            label: "Razonó",
            value: formatMs(phases.reasoningMs),
            hint: "Tiempo pensando antes de escribir"
          }
        ]
      : []),
    {
      label: "Entrada",
      value: inputTokens === null ? "—" : formatTokens(inputTokens),
      hint: "Tokens de entrada: tu reto y las instrucciones"
    },
    {
      label: "Salida",
      value: outputTokens === null ? "—" : approx + formatTokens(outputTokens),
      hint: "Tokens de salida: lo que escribió"
    },
    {
      label: "Costo",
      value: costLabel(cost),
      hint: wins.includes("cost")
        ? "Costo de esta respuesta · el más barato de la ronda"
        : "Costo de esta respuesta"
    }
  ]

  return (
    <div className="flex flex-col gap-2">
      <dl className="grid grid-cols-3 gap-1.5">
        <Figure
          label="Total"
          value={formatMs(phases?.totalMs ?? null)}
          hint="Tiempo total desde que pulsaste Pelear"
          best={wins.includes("totalMs")}
        />
        <Figure
          label="1.er token"
          value={formatMs(phases?.firstTokenMs ?? null)}
          hint="Cuánto tardó en empezar a responder"
          best={wins.includes("firstTokenMs")}
        />
        <Figure
          label="Velocidad"
          value={
            tokensPerSecond === null
              ? "—"
              : approx + formatSpeed(tokensPerSecond)
          }
          hint="Tokens de salida por segundo, desde la primera palabra"
          best={wins.includes("tokensPerSecond")}
        />
      </dl>
      <dl className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-xs tabular-nums">
        {details.map(({ label, value, hint }) => (
          <Hint
            key={label}
            hint={hint}
            className="flex gap-1"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </Hint>
        ))}
      </dl>
    </div>
  )
}

/** Una cifra grande del marcador. */
function Figure({
  label,
  value,
  hint,
  best
}: {
  label: string
  value: string
  hint: string
  best: boolean
}) {
  return (
    <Hint
      hint={best ? `${hint} · la mejor de la ronda` : hint}
      className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-sidebar px-3 py-2"
    >
      <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        {label}
        {best && (
          <span className="rounded-sm bg-foreground px-1 text-[10px] leading-4 font-semibold text-background">
            Mejor
          </span>
        )}
      </dt>
      <dd className="truncate text-base font-semibold tabular-nums">{value}</dd>
    </Hint>
  )
}

/** Un grupo del marcador que se puede enfocar y explica qué es en un tooltip. */
function Hint({
  hint,
  className,
  children
}: {
  hint: string
  className: string
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          tabIndex={0}
          className={`outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
        >
          {children}
        </div>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  )
}

function costLabel(cost: number | null | undefined): string {
  if (cost === undefined) return "—"
  if (cost === null) return "Sin precio"
  return formatCost(cost)
}
