"use client"

import { BrandLogo } from "@/components/brand-logo"
import { FormMessage } from "@/components/form/form-message"
import { useActionData } from "@/hooks/use-action-data"
import { findProvider, parseModelId } from "@/libs/ai/providers"
import { formatCost, formatTokens } from "@/libs/format"
import { getUsage } from "../../actions/get-usage"
import type { ModelOption } from "../../types"
import { TabSection } from "./tab-section"
import { TabEmpty, TabLoading } from "./tab-status"

/** Uso: tokens y costo en total y por modelo. */
export function UsageTab({ models }: { models: ModelOption[] }) {
  const { data: usage, failed } = useActionData(getUsage)

  if (failed) {
    return (
      <FormMessage
        result={{ error: "No pudimos cargar tu uso. Cierra y vuelve a abrir." }}
      />
    )
  }

  if (!usage) return <TabLoading>Cargando tu uso…</TabLoading>

  if (usage.length === 0) {
    return (
      <TabEmpty>
        Aún no hay uso. Aquí verás los tokens y el costo de cada modelo que
        uses.
      </TabEmpty>
    )
  }

  const totals = usage.reduce(
    (sum, row) => ({
      answers: sum.answers + row.answers,
      input: sum.input + row.inputTokens,
      output: sum.output + row.outputTokens,
      cost: sum.cost + (row.cost ?? 0)
    }),
    { answers: 0, input: 0, output: 0, cost: 0 }
  )
  const maxTokens = Math.max(
    ...usage.map((row) => row.inputTokens + row.outputTokens)
  )

  return (
    <>
      <TabSection title="En total">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            label="Respuestas"
            value={String(totals.answers)}
          />
          <Stat
            label="Tokens de entrada"
            value={formatTokens(totals.input)}
          />
          <Stat
            label="Tokens de salida"
            value={formatTokens(totals.output)}
          />
          <Stat
            label="Costo"
            value={formatCost(totals.cost)}
          />
        </dl>
      </TabSection>

      <TabSection
        title="Por modelo"
        description="Ordenados por tokens usados."
      >
        <ul className="flex flex-col gap-1">
          {usage.map((row) => {
            const { source, modelId } = parseModelId(row.model)
            const name =
              models.find((item) => item.id === row.model)?.name ?? modelId
            const tokens = row.inputTokens + row.outputTokens

            return (
              <li
                key={row.model}
                className="rounded-xl bg-sidebar p-3"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background">
                    <BrandLogo
                      name={
                        source === "openrouter"
                          ? modelId.split("/")[0]
                          : (findProvider(source)?.name ?? source)
                      }
                      className="size-4"
                    />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {row.answers} respuestas · {formatTokens(row.inputTokens)}{" "}
                      entrada · {formatTokens(row.outputTokens)} salida
                    </span>
                  </span>
                  <span className="text-right text-sm font-semibold tabular-nums">
                    {row.cost === null ? "Sin precio" : formatCost(row.cost)}
                  </span>
                </div>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-foreground"
                    style={{ width: `${(tokens / maxTokens) * 100}%` }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      </TabSection>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-sidebar px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
