"use client"

import {
  Context,
  ContextContent,
  ContextTrigger
} from "@/components/ai-elements/context"
import { formatCost, formatTokens } from "@/libs/format"
import type { ChatMessage } from "../../types"

/**
 * Contador de la cabecera. Contexto = tokens de la última respuesta;
 * costo = suma de todas. Al pasar el mouse muestra el detalle.
 */
export function ContextMeter({
  messages,
  maxTokens
}: {
  messages: ChatMessage[]
  maxTokens: number
}) {
  const answers = messages.filter((item) => item.role === "assistant")
  const usage = answers.at(-1)?.metadata?.usage
  const used = usage?.totalTokens ?? 0
  let totalTokens = 0
  let cost = 0
  for (const answer of answers) {
    totalTokens += answer.metadata?.usage?.totalTokens ?? 0
    cost += answer.metadata?.cost ?? 0
  }
  const hasUnknownCost = answers.some((item) => item.metadata?.cost === null)
  const percent = maxTokens > 0 ? Math.min(used / maxTokens, 1) : 0

  return (
    <Context
      usedTokens={used}
      maxTokens={maxTokens || 1}
      usage={usage}
    >
      <ContextTrigger>
        <button
          type="button"
          aria-label={`Contexto: ${formatTokens(used)} de ${formatTokens(maxTokens)}. Costo: ${formatCost(cost)}`}
          className="flex h-8 items-center gap-2 rounded-full bg-sidebar px-3 text-xs font-medium tabular-nums transition-colors hover:bg-muted"
        >
          <Ring percent={percent} />
          <span>
            {formatTokens(used)}
            <span className="text-muted-foreground">
              {" "}
              / {formatTokens(maxTokens)}
            </span>
          </span>
          <span
            aria-hidden
            className="h-3 w-px bg-muted-foreground/30"
          />
          <span className={cost > 0 ? "" : "text-muted-foreground"}>
            {formatCost(cost)}
          </span>
        </button>
      </ContextTrigger>

      <ContextContent
        side="bottom"
        align="end"
        className="w-72 rounded-2xl p-4"
      >
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-semibold">Contexto</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {Math.round(percent * 100)}% usado
          </p>
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-foreground transition-[width]"
            style={{ width: `${Math.max(percent * 100, used > 0 ? 2 : 0)}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">
          {formatTokens(used)} de {formatTokens(maxTokens)} tokens
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-2 text-xs tabular-nums">
          <Stat
            label="Entrada"
            value={formatTokens(usage?.inputTokens ?? 0)}
          />
          <Stat
            label="Salida"
            value={formatTokens(usage?.outputTokens ?? 0)}
          />
          <Stat
            label="Razonamiento"
            value={formatTokens(
              usage?.outputTokenDetails?.reasoningTokens ?? 0
            )}
          />
          <Stat
            label="Toda la charla"
            value={formatTokens(totalTokens)}
          />
        </dl>

        <div className="mt-4 flex items-center justify-between rounded-xl bg-sidebar px-3 py-2.5">
          <span className="text-xs text-muted-foreground">
            Costo de la conversación
          </span>
          <span className="text-sm font-semibold tabular-nums">
            {formatCost(cost)}
          </span>
        </div>
        {hasUnknownCost && (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Algún modelo no informa su precio: el costo real puede ser mayor.
          </p>
        )}
      </ContextContent>
    </Context>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-sidebar px-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold">{value}</dd>
    </div>
  )
}

/** Anillo que se llena según el contexto usado (0 a 1). */
function Ring({ percent }: { percent: number }) {
  const radius = 6
  const circumference = 2 * Math.PI * radius

  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className="size-3.5 -rotate-90"
    >
      <circle
        cx="8"
        cy="8"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth="2.5"
      />
      <circle
        cx="8"
        cy="8"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - percent)}
      />
    </svg>
  )
}
