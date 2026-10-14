import { useState } from "react"
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native"
import Svg, {
  Circle,
  G,
  Line,
  Polyline,
  Rect,
  Text as SvgText
} from "react-native-svg"
import { ModelMark } from "@/components/models"
import { Text } from "@/components/ui/text"
import { type ModelInfo, findModel } from "@/libs/ai/models"
import {
  formatCost,
  formatMs,
  formatSpeed,
  formatTokens,
  plural
} from "@/libs/format"
import { FONTS, RADIUS, sans, useTheme } from "@/theme"
import { paletteColor } from "../libs/battle-chat"
import {
  type ChartSeries,
  type HoverItem,
  axisAnchor,
  endLabels,
  hasWritten,
  niceMax,
  speedAt,
  stateAt
} from "../libs/chart"
import { costLabel, isRunning, placements, winners } from "../libs/metrics"
import { pointAt, seriesColor } from "../libs/series"
import type {
  BattleRun,
  LaneResult,
  LaneState,
  LaneStatus,
  LaneView,
  MetricKey,
  SeriesPoint
} from "../types"
import { BattleLane, LaneCard, LaneTabs } from "./lane"

/*
 * Los resultados de la ronda (web: battle-results, results-toolbar,
 * battle-analysis, tokens-chart y results-table).
 */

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

/** El color de cada modelo en la paleta del tema. */
function useSeriesColor() {
  const { colors } = useTheme()
  return (index: number) => paletteColor(seriesColor(index), colors)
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
  onResult,
  onRetry
}: {
  models: ModelInfo[]
  selected: string[]
  run: BattleRun | null
  restarts: Record<string, number>
  stopped: boolean
  results: Record<string, LaneResult>
  series: Record<string, SeriesPoint[]>
  view: LaneView
  onViewChange: (view: LaneView) => void
  onResult: (result: LaneResult) => void
  onRetry: (modelId: string) => void
}) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const colorOf = useSeriesColor()

  if (selected.length === 0 && !run) {
    return (
      <Text
        variant="small"
        tone="muted"
        style={[styles.emptyResults, { backgroundColor: colors.sidebar }]}
      >
        Añade modelos y aparecerán aquí, listos para pelear.
      </Text>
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
  // Cards de 352px (`22rem`) como mínimo, en las columnas que quepan.
  const columns = Math.max(1, Math.floor((width - 64) / 368))

  return (
    <View style={[styles.results, { backgroundColor: colors.sidebar }]}>
      {run && <RoundHeader run={run} />}
      <ResultsToolbar
        view={view}
        onViewChange={onViewChange}
        lanes={
          run
            ? run.modelIds.map((id, index) => ({
                id,
                name: findModel(models, id).name,
                color: colorOf(index),
                status: results[id]?.status ?? "waiting"
              }))
            : []
        }
      />

      <View style={styles.grid}>
        {ids.map((id, index) => {
          const model = findModel(models, id)
          const chat = run?.chats[id]
          const cell = { width: `${100 / columns}%` as const, padding: 6 }
          return (
            <View
              key={run && chat ? `${run.id}-${id}-${restarts[id] ?? 0}` : id}
              style={cell}
            >
              {!run || !chat ? (
                <LaneCard
                  model={model}
                  lane={IDLE_LANE}
                  standing={{ color: colorOf(index), wins: [] }}
                  view={view}
                />
              ) : (
                <BattleLane
                  model={model}
                  standing={{
                    color: colorOf(index),
                    place: places[id],
                    track: written(id) / leader,
                    wins: winsOf(best, id)
                  }}
                  chat={chat}
                  startedAt={restarts[id] ?? run.startedAt}
                  stopped={stopped}
                  view={view}
                  onResult={onResult}
                  onRetry={() => onRetry(id)}
                />
              )}
            </View>
          )
        })}
      </View>

      {run && (
        <BattleAnalysis
          models={models}
          run={run}
          results={results}
          series={series}
        />
      )}
    </View>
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
    <View style={styles.round}>
      <Text
        numberOfLines={4}
        style={styles.roundTitle}
      >
        {run.prompt}
      </Text>
      <Text
        variant="caption"
        tone="muted"
      >
        {details.join(" · ")}
      </Text>
    </View>
  )
}

function ResultsToolbar({
  view,
  onViewChange,
  lanes
}: {
  view: LaneView
  onViewChange: (view: LaneView) => void
  lanes: { id: string; name: string; color: string; status: LaneStatus }[]
}) {
  const { colors } = useTheme()
  const finished = lanes.filter((lane) => !isRunning(lane.status)).length

  return (
    <View style={styles.toolbar}>
      <LaneTabs
        views={["answer", "code", "preview"]}
        current={view}
        onChange={onViewChange}
        label="Qué mostrar en todas las cards"
      />
      {lanes.length > 0 && (
        <View style={styles.progress}>
          <View
            accessibilityLabel="Cómo va cada modelo"
            style={styles.pills}
          >
            {lanes.map((lane) => (
              <View
                key={lane.id}
                accessibilityLabel={`${lane.name}: ${laneLabel(lane.status)}`}
                style={[
                  styles.pill,
                  {
                    backgroundColor:
                      lane.status === "done"
                        ? lane.color
                        : lane.status === "error"
                          ? colors.destructive
                          : colors.muted
                  }
                ]}
              />
            ))}
          </View>
          <Text
            variant="caption"
            tone="muted"
            accessibilityLiveRegion="polite"
          >
            {finished}/{lanes.length}
          </Text>
        </View>
      )}
    </View>
  )
}

function laneLabel(status: LaneStatus): string {
  if (status === "done") return "terminó"
  if (status === "error") return "falló"
  if (status === "stopped") return "detenido"
  return "sigue"
}

function BattleAnalysis({
  models,
  run,
  results,
  series
}: {
  models: ModelInfo[]
  run: BattleRun
  results: Record<string, LaneResult>
  series: Record<string, SeriesPoint[]>
}) {
  const { colors } = useTheme()
  const colorOf = useSeriesColor()
  const rows = run.modelIds.map((id, index) => ({
    model: findModel(models, id),
    color: colorOf(index),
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
    <View style={[styles.analysis, { backgroundColor: colors.background }]}>
      <View style={styles.analysisHead}>
        <Text style={styles.analysisTitle}>Cómo terminó la pelea</Text>
        <Text
          variant="xs"
          tone="muted"
        >
          {formatTokens(totalTokens)} tokens escritos · {formatCost(totalCost)}{" "}
          en total
          {fastest && ` · ${fastest} escribió más rápido`}
        </Text>
      </View>

      {podium.length > 0 ? (
        <View style={styles.podium}>
          {podium.map(({ model, color, result }) => {
            const place = places[model.id]
            const gap = (result?.totalMs ?? 0) - leaderMs
            const first = place === 1
            return (
              <View
                key={model.id}
                style={[
                  styles.step,
                  {
                    backgroundColor: first ? colors.foreground : colors.sidebar
                  }
                ]}
              >
                <Text
                  style={[
                    styles.stepPlace,
                    { color: first ? colors.background : colors.foreground }
                  ]}
                >
                  {place}.º
                </Text>
                <ModelMark
                  modelId={model.id}
                  provider={model.provider}
                />
                <View style={styles.flex}>
                  <View style={styles.stepName}>
                    <View style={[styles.dot, { backgroundColor: color }]} />
                    <Text
                      variant="label"
                      numberOfLines={1}
                      style={{
                        color: first ? colors.background : colors.foreground
                      }}
                    >
                      {model.name}
                    </Text>
                  </View>
                  <Text
                    variant="xs"
                    style={{
                      color: first ? colors.background : colors.foreground,
                      opacity: 0.7
                    }}
                  >
                    {formatMs(result?.totalMs ?? null)}
                    {place > 1 && ` · +${formatMs(gap)}`}
                    {result?.tokensPerSecond
                      ? ` · ${formatSpeed(result.tokensPerSecond)}`
                      : ""}
                  </Text>
                </View>
              </View>
            )
          })}
        </View>
      ) : (
        <Text
          variant="small"
          tone="muted"
        >
          El podio aparece cuando terminen los modelos.
        </Text>
      )}

      <View style={styles.chartBlock}>
        <Text
          variant="caption"
          tone="muted"
        >
          Tokens escritos en el tiempo
        </Text>
        <TokensChart
          series={rows.map((row) => ({
            id: row.model.id,
            name: row.model.name,
            color: row.color,
            points: series[row.model.id] ?? [],
            result: row.result
          }))}
        />
        <View
          accessibilityLabel="Leyenda"
          style={styles.legend}
        >
          {rows.map((row) => (
            <View
              key={row.model.id}
              style={styles.legendItem}
            >
              <View
                style={[styles.legendLine, { backgroundColor: row.color }]}
              />
              <Text variant="xs">{row.model.name}</Text>
            </View>
          ))}
        </View>
      </View>

      <ResultsTable rows={rows} />
    </View>
  )
}

const HEIGHT = 240
const PAD = { top: 12, right: 16, bottom: 28, left: 44 }
// Con 4 líneas o menos, cada una lleva su nombre al final (además de la leyenda).
const MAX_DIRECT_LABELS = 4

/** La gráfica de tokens: al tocarla (o pasar el mouse) muestra ese instante. */
function TokensChart({ series }: { series: ChartSeries[] }) {
  const { colors } = useTheme()
  const [width, setWidth] = useState(320)
  const [hoverT, setHoverT] = useState<number | null>(null)

  const all = series.flatMap((item) => item.points)
  const maxT = Math.max(1000, ...all.map((point) => point.t))
  const maxTokens = niceMax(Math.max(10, ...all.map((point) => point.tokens)))
  const plotW = width - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (t: number) => PAD.left + (t / maxT) * plotW
  const y = (tokens: number) => PAD.top + plotH - (tokens / maxTokens) * plotH

  function scrub(locationX: number) {
    const ratio = (locationX - PAD.left) / plotW
    setHoverT(Math.min(Math.max(ratio, 0), 1) * maxT)
  }

  const labels =
    series.length <= MAX_DIRECT_LABELS ? endLabels(series, x, y) : []
  const hover: HoverItem[] = []
  if (hoverT !== null) {
    for (const item of series) {
      const point = pointAt(item.points, hoverT)
      if (point) hover.push({ ...item, point, t: hoverT })
    }
  }

  const axisText = {
    fill: colors.mutedForeground,
    fontSize: 11,
    fontFamily: FONTS.regular
  }

  return (
    <View
      onLayout={(event) =>
        setWidth(Math.max(280, event.nativeEvent.layout.width))
      }
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(event) => scrub(event.nativeEvent.locationX)}
      onResponderMove={(event) => scrub(event.nativeEvent.locationX)}
      onResponderRelease={() => setHoverT(null)}
      onResponderTerminate={() => setHoverT(null)}
      accessibilityRole="image"
      accessibilityLabel="Tokens de salida de cada modelo a lo largo del tiempo"
    >
      <Svg
        width={width}
        height={HEIGHT}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((step) => (
          <G key={`y${step}`}>
            <Line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(step * maxTokens)}
              y2={y(step * maxTokens)}
              stroke={colors.muted}
              strokeDasharray={step ? "2 4" : undefined}
            />
            <SvgText
              x={PAD.left - 8}
              y={y(step * maxTokens) + 4}
              textAnchor="end"
              {...axisText}
            >
              {formatTokens(Math.round(step * maxTokens))}
            </SvgText>
          </G>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((step) => (
          <SvgText
            key={`x${step}`}
            x={x(step * maxT)}
            y={HEIGHT - 8}
            textAnchor={axisAnchor(step)}
            {...axisText}
          >
            {formatMs(step * maxT)}
          </SvgText>
        ))}

        {series.map((item) => {
          const last = item.points.at(-1)
          return (
            <G key={item.id}>
              <Polyline
                points={item.points
                  .map((point) => `${x(point.t)},${y(point.tokens)}`)
                  .join(" ")}
                fill="none"
                stroke={item.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {last && (
                <Circle
                  cx={x(last.t)}
                  cy={y(last.tokens)}
                  r={4}
                  fill={item.color}
                  stroke={colors.background}
                  strokeWidth={2}
                />
              )}
            </G>
          )
        })}

        {labels.map((label) => (
          <SvgText
            key={label.id}
            x={label.x}
            y={label.y + 4}
            textAnchor="end"
            fill={colors.foreground}
            fontSize={11}
            fontFamily={FONTS.medium}
          >
            {label.name}
          </SvgText>
        ))}

        {hover.filter(hasWritten).map((item) => (
          <Circle
            key={item.id}
            cx={x(item.t)}
            cy={y(item.point.tokens)}
            r={3.5}
            fill={item.color}
            stroke={colors.background}
            strokeWidth={2}
          />
        ))}
        {hoverT !== null && (
          <Line
            x1={x(hoverT)}
            x2={x(hoverT)}
            y1={PAD.top}
            y2={PAD.top + plotH}
            stroke={colors.mutedForeground}
            strokeDasharray="3 3"
          />
        )}
        <Rect
          x={PAD.left}
          y={PAD.top}
          width={plotW}
          height={plotH}
          fill="transparent"
        />
      </Svg>

      {hoverT !== null && hover.length > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.tooltip,
            { backgroundColor: colors.muted },
            x(hoverT) > width / 2
              ? { right: width - x(hoverT) + 12 }
              : { left: x(hoverT) + 12 }
          ]}
        >
          <Text
            variant="caption"
            tone="muted"
          >
            {formatMs(hoverT)}
          </Text>
          {hover.map((item) => (
            <View
              key={item.id}
              style={styles.tooltipRow}
            >
              <View style={[styles.dot, { backgroundColor: item.color }]} />
              <Text
                variant="xs"
                numberOfLines={1}
                style={styles.flex}
              >
                {item.name}
              </Text>
              <Text
                variant="xs"
                tone="muted"
              >
                {formatTokens(item.point.tokens)} · {speedAt(item)} ·{" "}
                {stateAt(item)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

const STATUS: Partial<Record<LaneStatus, string>> = {
  waiting: "Esperando",
  writing: "Escribiendo",
  stopped: "Detenido",
  error: "Falló"
}

const COLUMNS = [
  "Total",
  "Primer token",
  "Respondiendo",
  "Velocidad",
  "Salida",
  "Costo"
]

/** Las mismas cifras en una tabla, fila por modelo. */
function ResultsTable({
  rows
}: {
  rows: { model: ModelInfo; color: string; result?: LaneResult }[]
}) {
  const { colors } = useTheme()

  return (
    <ScrollView horizontal>
      <View style={styles.table}>
        <View style={styles.tr}>
          <Text
            variant="xs"
            tone="muted"
            style={styles.modelCell}
          >
            Modelo
          </Text>
          {COLUMNS.map((column) => (
            <Text
              key={column}
              variant="xs"
              tone="muted"
              style={styles.cell}
            >
              {column}
            </Text>
          ))}
        </View>
        {rows.map(({ model, color, result }) => (
          <View
            key={model.id}
            style={[styles.tr, styles.row, { borderTopColor: colors.muted }]}
          >
            <View style={[styles.modelCell, styles.modelName]}>
              <View style={[styles.dot, { backgroundColor: color }]} />
              <ModelMark
                modelId={model.id}
                provider={model.provider}
              />
              <Text
                variant="label"
                numberOfLines={1}
                style={styles.flex}
              >
                {model.name}
              </Text>
            </View>
            {result && result.status !== "done" ? (
              <Text
                variant="caption"
                tone={result.status === "error" ? "destructive" : "muted"}
                style={styles.statusCell}
              >
                {STATUS[result.status] ?? "—"}
              </Text>
            ) : (
              [
                formatMs(result?.totalMs ?? null),
                formatMs(result?.firstTokenMs ?? null),
                formatMs(result?.respondingMs ?? null),
                formatSpeed(result?.tokensPerSecond ?? null),
                result?.outputTokens == null
                  ? "—"
                  : formatTokens(result.outputTokens),
                costLabel(result?.cost)
              ].map((value, index) => (
                <Text
                  key={index}
                  variant="label"
                  style={styles.cell}
                >
                  {value}
                </Text>
              ))
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  emptyResults: {
    borderRadius: RADIUS.frame,
    paddingHorizontal: 16,
    paddingVertical: 48,
    textAlign: "center"
  },
  results: { gap: 16, borderRadius: RADIUS.frame, padding: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", margin: -6 },
  round: { gap: 8, paddingHorizontal: 8, paddingTop: 8 },
  roundTitle: { fontFamily: sans(600), fontSize: 20, lineHeight: 26 },
  toolbar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 8
  },
  progress: { flexDirection: "row", alignItems: "center", gap: 8 },
  pills: { flexDirection: "row", gap: 4 },
  pill: { width: 20, height: 6, borderRadius: 3 },
  analysis: { gap: 24, borderRadius: RADIUS["2xl"], padding: 16 },
  analysisHead: { gap: 4 },
  analysisTitle: { fontFamily: sans(600), fontSize: 14 },
  podium: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  step: {
    flexGrow: 1,
    flexBasis: 192,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  stepPlace: { fontFamily: sans(600), fontSize: 24 },
  stepName: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chartBlock: { gap: 12 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendLine: { width: 12, height: 2, borderRadius: 1 },
  tooltip: {
    position: "absolute",
    top: 8,
    minWidth: 208,
    maxWidth: 300,
    gap: 4,
    borderRadius: RADIUS.xl,
    padding: 8
  },
  tooltipRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  table: { minWidth: 704 },
  tr: { flexDirection: "row", alignItems: "center" },
  row: { borderTopWidth: 1, paddingVertical: 10 },
  modelCell: { width: 224, paddingRight: 12 },
  modelName: { flexDirection: "row", alignItems: "center", gap: 8 },
  cell: { width: 96, paddingRight: 12 },
  statusCell: { width: 576 }
})
