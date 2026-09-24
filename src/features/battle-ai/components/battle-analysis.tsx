import { ModelMark } from "@/components/models/model-mark"
import { type ModelInfo, findModel } from "@/libs/ai/models"
import { formatCost, formatTokens } from "@/libs/format"
import { formatMs, formatSpeed, placements, winners } from "../libs/metrics"
import { seriesColor } from "../libs/series"
import type { BattleRun, LaneResult, SeriesPoint } from "../types"
import { ResultsTable } from "./results-table"
import { TokensChart } from "./tokens-chart"

interface BattleAnalysisProps {
  models: ModelInfo[]
  run: BattleRun
  results: Record<string, LaneResult>
  series: Record<string, SeriesPoint[]>
}

/**
 * Cómo terminó la ronda: el podio (orden de llegada, con la ventaja sobre
 * el primero), la gráfica de tokens y costo en el tiempo, y la tabla con
 * todas las cifras.
 */
export function BattleAnalysis({
  models,
  run,
  results,
  series
}: BattleAnalysisProps) {
  const rows = run.modelIds.map((id, index) => ({
    model: findModel(models, id),
    color: seriesColor(index),
    result: results[id]
  }))
  const finished = rows.flatMap((row) => (row.result ? [row.result] : []))
  const best = winners(finished)
  const places = placements(finished)
  const podium = rows
    .filter((row) => places[row.model.id])
    .sort((a, b) => places[a.model.id] - places[b.model.id])
  const leaderMs = podium[0]?.result?.totalMs ?? 0
  const totalTokens = finished.reduce(
    (sum, item) => sum + (item.outputTokens ?? 0),
    0
  )
  const totalCost = finished.reduce((sum, item) => sum + (item.cost ?? 0), 0)
  const fastest = best.tokensPerSecond
    ? findModel(models, best.tokensPerSecond).name
    : null

  return (
    <section
      aria-labelledby="battle-analysis"
      className="flex flex-col gap-6 rounded-2xl bg-background p-4 md:p-5"
    >
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <h2
          id="battle-analysis"
          className="text-sm font-semibold"
        >
          Cómo terminó la pelea
        </h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatTokens(totalTokens)} tokens escritos · {formatCost(totalCost)}{" "}
          en total
          {fastest && ` · ${fastest} escribió más rápido`}
        </p>
      </header>

      {podium.length > 0 ? (
        <ol className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
          {podium.map(({ model, color, result }) => {
            const place = places[model.id]
            const gap = (result?.totalMs ?? 0) - leaderMs
            return (
              <li
                key={model.id}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
                  place === 1 ? "bg-foreground text-background" : "bg-sidebar"
                }`}
              >
                <span className="text-2xl font-semibold tabular-nums">
                  {place}.º
                </span>
                <ModelMark
                  modelId={model.id}
                  provider={model.provider}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: color }}
                    />
                    {model.name}
                  </span>
                  <span className="block text-xs tabular-nums opacity-70">
                    {formatMs(result?.totalMs ?? null)}
                    {place > 1 && ` · +${formatMs(gap)}`}
                    {result?.tokensPerSecond
                      ? ` · ${formatSpeed(result.tokensPerSecond)}`
                      : ""}
                  </span>
                </span>
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">
          El podio aparece cuando terminen los modelos.
        </p>
      )}

      <div className="flex min-w-0 flex-col gap-3">
        <h3 className="text-xs font-medium text-muted-foreground">
          Tokens escritos en el tiempo
        </h3>
        <TokensChart
          series={rows.map((row) => ({
            id: row.model.id,
            name: row.model.name,
            color: row.color,
            points: series[row.model.id] ?? [],
            result: row.result
          }))}
        />
        <ul
          aria-label="Leyenda"
          className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs"
        >
          {rows.map((row) => (
            <li
              key={row.model.id}
              className="flex items-center gap-1.5"
            >
              <span
                aria-hidden
                className="h-0.5 w-3 rounded-full"
                style={{ background: row.color }}
              />
              {row.model.name}
            </li>
          ))}
        </ul>
      </div>

      <ResultsTable rows={rows} />
    </section>
  )
}
