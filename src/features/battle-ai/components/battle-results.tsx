import type { Ref } from "react"
import { type ModelInfo, findModel } from "@/libs/ai/models"
import { plural } from "@/libs/format"
import { placements, winners } from "../libs/metrics"
import { seriesColor } from "../libs/series"
import type {
  BattleRun,
  LaneResult,
  LaneState,
  LaneView,
  MetricKey,
  SeriesPoint
} from "../types"
import { BattleAnalysis } from "./battle-analysis"
import { BattleLane } from "./battle-lane"
import { LaneCard } from "./lane-card"
import { ResultsToolbar } from "./results-toolbar"

// Antes de la primera ronda, cada modelo elegido espera en su card.
const IDLE_LANE: LaneState = {
  status: "idle",
  phases: null,
  text: "",
  inputTokens: null,
  outputTokens: null,
  tokensPerSecond: null,
  cost: undefined
}

interface BattleResultsProps {
  models: ModelInfo[]
  selected: string[]
  run: BattleRun | null
  /** Cuándo se reintentó cada modelo (su cronómetro parte de ahí). */
  restarts: Record<string, number>
  stopped: boolean
  results: Record<string, LaneResult>
  series: Record<string, SeriesPoint[]>
  view: LaneView
  onViewChange: (view: LaneView) => void
  syncScroll: boolean
  onSyncScrollChange: (value: boolean) => void
  /** Registra la caja con scroll de cada card para sincronizarlas. */
  registerScroll: Ref<HTMLDivElement>
  onResult: (result: LaneResult) => void
  onRetry: (modelId: string) => void
}

export function BattleResults({
  models,
  selected,
  run,
  restarts,
  stopped,
  results,
  series,
  view,
  onViewChange,
  syncScroll,
  onSyncScrollChange,
  registerScroll,
  onResult,
  onRetry
}: BattleResultsProps) {
  if (selected.length === 0 && !run) {
    return (
      <p className="rounded-[28px] bg-sidebar px-4 py-12 text-center text-sm text-muted-foreground">
        Añade modelos y aparecerán aquí, listos para pelear.
      </p>
    )
  }

  const roundResults = (run?.modelIds ?? []).flatMap((id) =>
    results[id] ? [results[id]] : []
  )
  const best = winners(roundResults)
  const places = placements(roundResults)
  const ids = run ? run.modelIds : selected
  const written = (id: string) => series[id]?.at(-1)?.tokens ?? 0
  const leader = Math.max(1, ...ids.map(written))

  return (
    <section
      aria-label="Resultados"
      className="flex flex-col gap-4 rounded-[28px] bg-sidebar p-3 md:p-4"
    >
      {run && (
        <div className="px-2 pt-2">
          <RoundHeader run={run} />
        </div>
      )}
      <ResultsToolbar
        view={view}
        onViewChange={onViewChange}
        syncScroll={syncScroll}
        onSyncScrollChange={onSyncScrollChange}
        lanes={
          run
            ? run.modelIds.map((id, index) => ({
                id,
                name: findModel(models, id).name,
                color: seriesColor(index),
                status: results[id]?.status ?? "waiting"
              }))
            : []
        }
      />

      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-3">
        {ids.map((id, index) => {
          const model = findModel(models, id)
          const chat = run?.chats[id]
          if (!run || !chat) {
            return (
              <LaneCard
                key={id}
                model={model}
                lane={IDLE_LANE}
                standing={{ color: seriesColor(index), wins: [] }}
                view={view}
              />
            )
          }
          return (
            <BattleLane
              key={`${run.id}-${id}-${restarts[id] ?? 0}`}
              model={model}
              standing={{
                color: seriesColor(index),
                place: places[id],
                track: written(id) / leader,
                wins: winsOf(best, id)
              }}
              chat={chat}
              startedAt={restarts[id] ?? run.startedAt}
              stopped={stopped}
              view={view}
              scrollRef={registerScroll}
              onResult={onResult}
              onRetry={() => onRetry(id)}
            />
          )
        })}
      </div>

      {run && (
        <BattleAnalysis
          models={models}
          run={run}
          results={results}
          series={series}
        />
      )}
    </section>
  )
}

function winsOf(
  best: Partial<Record<MetricKey, string>>,
  modelId: string
): MetricKey[] {
  return (Object.keys(best) as MetricKey[]).filter(
    (key) => best[key] === modelId
  )
}

function RoundHeader({ run }: { run: BattleRun }) {
  const details = [
    plural(run.modelIds.length, "modelo", "modelos"),
    run.webMode ? "Página web" : "Respuesta libre"
  ]

  return (
    <header className="flex flex-col gap-2">
      <h2
        title={run.prompt}
        className="line-clamp-4 text-xl font-semibold tracking-tight text-balance whitespace-pre-wrap md:text-2xl"
      >
        {run.prompt}
      </h2>
      <p className="text-xs font-medium text-muted-foreground">
        {details.join(" · ")}
      </p>
    </header>
  )
}
