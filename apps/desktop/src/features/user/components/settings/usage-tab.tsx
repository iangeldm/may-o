"use client"

import { BrandLogo } from "@/components/brand-logo"
import { FormMessage } from "@/components/form/form-message"
import { SITE } from "@/config/site"
import { useActionData } from "@/hooks/use-action-data"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider, parseModelId } from "@/libs/ai/providers"
import { formatCost, formatTokens } from "@/libs/format"
import { getUsage } from "../../actions/get-usage"
import { getWorkUsage } from "../../actions/get-work-usage"
import type { ModelUsage, WorkUsage } from "../../types"
import { SettingsCard } from "./setting-rows"
import { SpendLimits } from "./spend-limits"
import { TabSection } from "./tab-section"
import { TabEmpty, TabLoading } from "./tab-status"

/** Uso: primero el gasto del mes y sus límites; luego el uso de siempre y el de Work. */
export function UsageTab({ models }: { models: ModelInfo[] }) {
  const { data: usage, failed } = useActionData(getUsage)
  const { data: work } = useActionData(getWorkUsage)

  return (
    <>
      <SpendLimits />

      <TabSection
        title="Desde que empezaste"
        description="Todo lo que has usado, sumando todos los modelos."
      >
        {failed ? (
          <FormMessage
            result={{
              error: "No pudimos cargar tu uso. Cierra y vuelve a abrir."
            }}
          />
        ) : !usage ? (
          <TabLoading>Cargando tu uso…</TabLoading>
        ) : usage.length === 0 ? (
          <TabEmpty>
            Aún no hay uso. Aquí verás los tokens y el costo de cada modelo que
            uses.
          </TabEmpty>
        ) : (
          <Totals totals={sumUsage(usage)} />
        )}
      </TabSection>

      {work && (
        <TabSection
          title={`${SITE.brand.name} Work`}
          description="Lo que usó el agente de Work en el escritorio (también la voz y sus tareas), con los modelos de tu cuenta. Ya está sumado arriba."
        >
          {work.answers === 0 ? (
            <TabEmpty>
              Aún no hay uso de Work. Cuenta desde que se agregó esta sección;
              los modelos locales no pasan por tu cuenta.
            </TabEmpty>
          ) : (
            <Totals totals={work} />
          )}
        </TabSection>
      )}

      {usage && usage.length > 0 && (
        <TabSection
          title="Por modelo"
          description="Ordenados por tokens usados."
        >
          <ModelList
            usage={usage}
            models={models}
          />
        </TabSection>
      )}
    </>
  )
}

type Total = Pick<
  WorkUsage,
  "answers" | "inputTokens" | "outputTokens" | "cost"
>

/** Todos los modelos sumados. */
function sumUsage(usage: ModelUsage[]): Total {
  return usage.reduce<Total>(
    (sum, row) => ({
      answers: sum.answers + row.answers,
      inputTokens: sum.inputTokens + row.inputTokens,
      outputTokens: sum.outputTokens + row.outputTokens,
      cost: (sum.cost ?? 0) + (row.cost ?? 0)
    }),
    { answers: 0, inputTokens: 0, outputTokens: 0, cost: 0 }
  )
}

function Totals({ totals }: { totals: Total }) {
  return (
    <dl className="grid grid-cols-2 gap-0.5 overflow-hidden rounded-2xl sm:grid-cols-4">
      <Stat
        label="Respuestas"
        value={String(totals.answers)}
      />
      <Stat
        label="Tokens de entrada"
        value={formatTokens(totals.inputTokens)}
      />
      <Stat
        label="Tokens de salida"
        value={formatTokens(totals.outputTokens)}
      />
      <Stat
        label="Costo"
        value={formatCost(totals.cost ?? 0)}
      />
    </dl>
  )
}

function ModelList({
  usage,
  models
}: {
  usage: ModelUsage[]
  models: ModelInfo[]
}) {
  const maxTokens = Math.max(
    ...usage.map((row) => row.inputTokens + row.outputTokens)
  )

  return (
    <SettingsCard as="ul">
      {usage.map((row) => {
        const { source, modelId } = parseModelId(row.model)
        const name =
          models.find((item) => item.id === row.model)?.name ?? modelId
        const tokens = row.inputTokens + row.outputTokens

        return (
          <li
            key={row.model}
            className="bg-sidebar px-4 py-3"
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
    </SettingsCard>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-sidebar px-4 py-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
