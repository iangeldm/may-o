import { type ReactNode, useEffect, useEffectEvent, useState } from "react"
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native"
import type { Chat } from "@ai-sdk/react"
import {
  Maximize2Icon,
  RotateCcwIcon,
  TriangleAlertIcon,
  XIcon
} from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Markdown } from "@/components/markdown"
import { ModelMark } from "@/components/models"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { ArtifactFrame } from "@/features/chat/components/artifact-frame"
import type { ModelInfo } from "@/libs/ai/models"
import { formatMs, formatSpeed, formatTokens } from "@/libs/format"
import { RADIUS, alpha, sans, useTheme } from "@/theme"
import { useBattleLane } from "../hooks/use-battle-lane"
import { costLabel, estimateTokens, isRunning } from "../libs/metrics"
import {
  type CodeBlocks,
  buildPreview,
  codeMarkdown,
  extractCode,
  hasPreview
} from "../libs/preview"
import type { Phases } from "../libs/timeline"
import type {
  BattleMessage,
  LaneResult,
  LaneStanding,
  LaneState,
  LaneStatus,
  LaneView,
  MetricKey
} from "../types"

/*
 * Un modelo en la ronda (web: battle-lane, lane-card, lane-metrics,
 * lane-content, lane-tabs y lane-viewer).
 */

const ALL_VIEWS: LaneView[] = ["answer", "code", "preview"]
const LABELS: Record<LaneView, string> = {
  answer: "Respuesta",
  code: "Código",
  preview: "Vista previa"
}

/** Pestañas segmentadas (como las del tema): la elegida es un chip de papel. */
export function LaneTabs({
  views,
  current,
  onChange,
  label
}: {
  views: LaneView[]
  current: LaneView
  onChange: (view: LaneView) => void
  label: string
}) {
  const { colors } = useTheme()
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[styles.tabs, { backgroundColor: colors.muted }]}
    >
      {views.map((view) => (
        <Pressable
          key={view}
          accessibilityRole="tab"
          accessibilityState={{ selected: current === view }}
          onPress={() => onChange(view)}
          style={[
            styles.tab,
            current === view && { backgroundColor: colors.background }
          ]}
        >
          <Text
            variant="caption"
            tone={current === view ? "default" : "muted"}
          >
            {LABELS[view]}
          </Text>
        </Pressable>
      ))}
    </View>
  )
}

/** Sigue el chat de un modelo y le cuenta su resultado a la batalla. */
export function BattleLane({
  model,
  standing,
  chat,
  startedAt,
  stopped,
  view,
  onResult,
  onRetry
}: {
  model: ModelInfo
  standing: LaneStanding
  chat: Chat<BattleMessage>
  startedAt: number
  stopped: boolean
  view: LaneView
  onResult: (result: LaneResult) => void
  onRetry: () => void
}) {
  const lane = useBattleLane(chat, startedAt, stopped)

  const usage = lane.metadata?.usage
  const writing = lane.status === "writing"
  const outputTokens =
    usage?.outputTokens ?? (lane.text ? estimateTokens(lane.text) : null)
  const liveSpeed =
    writing && outputTokens && lane.phases.respondingMs
      ? outputTokens / (lane.phases.respondingMs / 1000)
      : null
  const finished = !isRunning(lane.status)

  const report = useEffectEvent(() =>
    onResult({
      modelId: model.id,
      status: lane.status,
      firstTokenMs: lane.phases.firstTokenMs,
      totalMs: lane.phases.totalMs,
      respondingMs: lane.phases.respondingMs || null,
      tokensPerSecond: lane.metadata?.tokensPerSecond ?? null,
      inputTokens: usage?.inputTokens ?? null,
      outputTokens: usage?.outputTokens ?? null,
      cost: lane.metadata?.cost ?? null
    })
  )
  useEffect(() => report(), [lane.status, lane.phases.phase, lane.metadata])

  return (
    <LaneCard
      model={model}
      lane={{
        status: lane.status,
        phases: lane.phases,
        text: lane.text,
        error: lane.error,
        warning: lane.warning,
        inputTokens: usage?.inputTokens ?? null,
        outputTokens,
        tokensPerSecond: lane.metadata?.tokensPerSecond ?? liveSpeed,
        cost: lane.metadata?.cost
      }}
      standing={standing}
      view={view}
      onRetry={finished && lane.status !== "done" ? onRetry : undefined}
    />
  )
}

export function LaneCard({
  model,
  lane,
  standing,
  view,
  onRetry
}: {
  model: ModelInfo
  lane: LaneState
  standing: LaneStanding
  /** Lo que eligió la barra de resultados para todas las cards. */
  view: LaneView
  onRetry?: () => void
}) {
  const { colors } = useTheme()
  const { status, phases, text, error, warning } = lane
  const { color, place, track = 0, wins } = standing
  const [expanded, setExpanded] = useState(false)
  const [viewerView, setViewerView] = useState<LaneView>(view)

  const blocks = extractCode(text)
  const code = codeMarkdown(blocks)
  const canPreview = status === "done" && hasPreview(blocks)
  const shown = shownView(view, canPreview, code !== "")
  const viewerShown = shownView(viewerView, canPreview, code !== "")

  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <View style={[styles.track, { backgroundColor: colors.muted }]}>
        <View
          style={[
            styles.trackFill,
            { width: `${Math.round(track * 100)}%`, backgroundColor: color }
          ]}
        />
      </View>

      <View style={styles.header}>
        <Place
          place={place}
          color={color}
        />
        <ModelMark
          modelId={model.id}
          provider={model.provider}
          size={32}
        />
        <View style={styles.flex}>
          <Text
            numberOfLines={1}
            style={styles.name}
          >
            {model.name}
          </Text>
          <Text
            variant="xs"
            tone="muted"
            numberOfLines={1}
          >
            {model.provider} ·{" "}
            <Text
              variant="xs"
              tone={
                status === "error"
                  ? "destructive"
                  : isRunning(status)
                    ? "default"
                    : "muted"
              }
            >
              {statusLabel(status, phases)}
            </Text>
          </Text>
        </View>
        {onRetry && (
          <IconButton
            label="Reintentar este modelo"
            onPress={onRetry}
          >
            <Icon
              icon={RotateCcwIcon}
              color="mutedForeground"
            />
          </IconButton>
        )}
        {text !== "" && (
          <IconButton
            label="Ver en grande"
            onPress={() => {
              setViewerView(shown)
              setExpanded(true)
            }}
          >
            <Icon
              icon={Maximize2Icon}
              color="mutedForeground"
            />
          </IconButton>
        )}
      </View>

      {(status !== "error" || text !== "") && (
        <LaneMetrics
          phases={phases}
          inputTokens={lane.inputTokens}
          outputTokens={lane.outputTokens}
          tokensPerSecond={lane.tokensPerSecond}
          cost={lane.cost}
          estimated={status === "writing"}
          wins={wins}
        />
      )}

      <View style={styles.contentBox}>
        <LaneContent
          view={shown}
          text={text}
          code={code}
          blocks={blocks}
          error={error}
          warning={warning}
          status={status}
          onRetry={onRetry}
        />
      </View>

      {expanded && (
        <LaneViewer
          model={model}
          onClose={() => setExpanded(false)}
          toolbar={
            <LaneTabs
              views={ALL_VIEWS.filter((item) =>
                item === "preview" ? canPreview : item !== "code" || code !== ""
              )}
              current={viewerShown}
              onChange={setViewerView}
              label={`Resultado de ${model.name}`}
            />
          }
        >
          <LaneContent
            view={viewerShown}
            text={text}
            code={code}
            blocks={blocks}
            error={error}
            warning={warning}
            status={status}
          />
        </LaneViewer>
      )}
    </View>
  )
}

/** Si la vista pedida aún no existe: la página cae al código, y este a la respuesta. */
function shownView(
  view: LaneView,
  canPreview: boolean,
  hasCode: boolean
): LaneView {
  if (view === "preview" && canPreview) return "preview"
  if (view !== "answer" && hasCode) return "code"
  return "answer"
}

function statusLabel(status: LaneStatus, phases: Phases | null): string {
  if (status === "idle") return "En espera"
  if (status === "error") return "Falló"
  if (status === "stopped") return "Detenido"
  if (status === "done")
    return `Terminó en ${formatMs(phases?.totalMs ?? null)}`
  if (phases?.phase === "reasoning") return "Razonando…"
  if (phases?.phase === "responding") return "Respondiendo…"
  return "Esperando el primer token…"
}

function IconButton({
  label,
  onPress,
  children
}: {
  label: string
  onPress: () => void
  children: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        pressed && { backgroundColor: colors.muted }
      ]}
    >
      {children}
    </Pressable>
  )
}

/** Su puesto (1.º en tinta) o, mientras no tenga, un punto de su color. */
function Place({ place, color }: { place?: number; color: string }) {
  const { colors } = useTheme()
  if (!place) {
    return <View style={[styles.dot, { backgroundColor: color }]} />
  }
  return (
    <View
      accessibilityLabel={`Puesto ${place}`}
      style={[
        styles.place,
        { backgroundColor: place === 1 ? colors.foreground : colors.sidebar }
      ]}
    >
      <Text
        style={[
          styles.placeText,
          { color: place === 1 ? colors.background : colors.foreground }
        ]}
      >
        {place}.º
      </Text>
    </View>
  )
}

function LaneMetrics({
  phases,
  inputTokens,
  outputTokens,
  tokensPerSecond,
  cost,
  estimated,
  wins
}: {
  phases: Phases | null
  inputTokens: number | null
  outputTokens: number | null
  tokensPerSecond: number | null
  cost: number | null | undefined
  estimated: boolean
  wins: MetricKey[]
}) {
  const approx = estimated ? "~" : ""
  const details = [
    ...(phases?.reasoningMs
      ? [{ label: "Razonó", value: formatMs(phases.reasoningMs) }]
      : []),
    {
      label: "Entrada",
      value: inputTokens === null ? "—" : formatTokens(inputTokens)
    },
    {
      label: "Salida",
      value: outputTokens === null ? "—" : approx + formatTokens(outputTokens)
    },
    { label: "Costo", value: costLabel(cost) }
  ]

  return (
    <View style={styles.metrics}>
      <View style={styles.figures}>
        <Figure
          label="Total"
          value={formatMs(phases?.totalMs ?? null)}
          best={wins.includes("totalMs")}
        />
        <Figure
          label="1.er token"
          value={formatMs(phases?.firstTokenMs ?? null)}
          best={wins.includes("firstTokenMs")}
        />
        <Figure
          label="Velocidad"
          value={
            tokensPerSecond === null
              ? "—"
              : approx + formatSpeed(tokensPerSecond)
          }
          best={wins.includes("tokensPerSecond")}
        />
      </View>
      <View style={styles.details}>
        {details.map(({ label, value }) => (
          <Text
            key={label}
            variant="xs"
            tone="muted"
          >
            {label}{" "}
            <Text
              variant="xs"
              style={styles.detailValue}
            >
              {value}
            </Text>
          </Text>
        ))}
      </View>
    </View>
  )
}

function Figure({
  label,
  value,
  best
}: {
  label: string
  value: string
  best: boolean
}) {
  const { colors } = useTheme()
  return (
    <View
      accessibilityLabel={
        best ? `${label}: ${value}, la mejor de la ronda` : `${label}: ${value}`
      }
      style={[styles.figure, { backgroundColor: colors.sidebar }]}
    >
      <View style={styles.figureHead}>
        <Text style={[styles.figureLabel, { color: colors.mutedForeground }]}>
          {label}
        </Text>
        {best && (
          <View style={[styles.best, { backgroundColor: colors.foreground }]}>
            <Text style={[styles.bestText, { color: colors.background }]}>
              Mejor
            </Text>
          </View>
        )}
      </View>
      <Text
        numberOfLines={1}
        style={styles.figureValue}
      >
        {value}
      </Text>
    </View>
  )
}

/** La respuesta, el código o la página (la de un modelo corre aislada). */
function LaneContent({
  view,
  text,
  code,
  blocks,
  error,
  warning,
  status,
  onRetry
}: {
  view: LaneView
  text: string
  code: string
  blocks: CodeBlocks
  error?: string
  warning?: string | null
  status: LaneStatus
  onRetry?: () => void
}) {
  const { colors } = useTheme()

  if (error && !text) {
    return (
      <View
        accessibilityRole="alert"
        style={styles.centered}
      >
        <Icon
          icon={TriangleAlertIcon}
          size={20}
          color="destructive"
        />
        <Text
          variant="label"
          tone="destructive"
          style={styles.center}
        >
          {error}
        </Text>
        {onRetry && <RetryButton onRetry={onRetry} />}
      </View>
    )
  }
  if (!text) {
    return (
      <View style={styles.emptyLane}>
        <Text
          variant="small"
          tone="muted"
        >
          {emptyMessage(status)}
        </Text>
        {status === "stopped" && onRetry && <RetryButton onRetry={onRetry} />}
      </View>
    )
  }

  const notice = error ?? warning
  const body =
    view === "preview" ? (
      <View style={styles.preview}>
        <ArtifactFrame
          html={buildPreview(blocks)}
          scripts
          title="Vista previa"
        />
      </View>
    ) : (
      <ScrollView nestedScrollEnabled>
        <Markdown text={view === "code" && code ? code : text} />
      </ScrollView>
    )

  return (
    <View style={styles.flexFill}>
      {notice ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.notice,
            {
              backgroundColor: alpha(
                error ? colors.destructive : colors.warning,
                0.1
              )
            }
          ]}
        >
          <Icon
            icon={TriangleAlertIcon}
            size={14}
            color={error ? "destructive" : "warning"}
          />
          <Text
            variant="caption"
            tone={error ? "destructive" : "warning"}
            style={styles.flex}
          >
            {notice}
          </Text>
        </View>
      ) : null}
      {body}
    </View>
  )
}

function emptyMessage(status: LaneStatus): string {
  if (status === "idle") return "Escribe el reto y pulsa Pelear."
  if (status === "stopped") return "Se detuvo antes de responder."
  return "La respuesta aparece aquí en cuanto empiece a escribir."
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onRetry}
      style={[styles.retry, { backgroundColor: colors.muted }]}
    >
      <Icon icon={RotateCcwIcon} />
      <Text variant="label">Reintentar</Text>
    </Pressable>
  )
}

/** Una card a pantalla completa, con sus pestañas. */
function LaneViewer({
  model,
  toolbar,
  onClose,
  children
}: {
  model: ModelInfo
  toolbar: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()

  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.viewer,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top + 8,
            paddingBottom: insets.bottom + 8
          }
        ]}
      >
        <View style={styles.viewerHead}>
          <ModelMark
            modelId={model.id}
            provider={model.provider}
            size={28}
          />
          <Text
            numberOfLines={1}
            style={[styles.name, styles.flex]}
          >
            {model.name}
          </Text>
          {toolbar}
          <IconButton
            label="Cerrar"
            onPress={onClose}
          >
            <Icon
              icon={XIcon}
              color="mutedForeground"
            />
          </IconButton>
        </View>
        <View style={styles.flexFill}>{children}</View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  flexFill: { flex: 1, gap: 12 },
  center: { textAlign: "center" },
  tabs: { flexDirection: "row", gap: 2, borderRadius: RADIUS.lg, padding: 2 },
  tab: {
    height: 28,
    justifyContent: "center",
    borderRadius: RADIUS.md,
    paddingHorizontal: 10
  },
  card: { height: 640, gap: 12, borderRadius: RADIUS["2xl"], padding: 16 },
  track: { height: 4, marginTop: -4, borderRadius: 2, overflow: "hidden" },
  trackFill: { height: "100%", borderRadius: 2 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  name: { fontFamily: sans(600), fontSize: 14, lineHeight: 20 },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  place: {
    height: 32,
    minWidth: 32,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center"
  },
  placeText: { fontFamily: sans(600), fontSize: 14 },
  metrics: { gap: 8 },
  figures: { flexDirection: "row", gap: 6 },
  figure: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  figureHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  figureLabel: { fontFamily: sans(500), fontSize: 11 },
  best: { borderRadius: 3, paddingHorizontal: 4 },
  bestText: { fontFamily: sans(600), fontSize: 10, lineHeight: 16 },
  figureValue: { fontFamily: sans(600), fontSize: 16, lineHeight: 22 },
  details: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 4,
    paddingHorizontal: 4
  },
  detailValue: { fontFamily: sans(500) },
  contentBox: { flex: 1, minHeight: 0 },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 16
  },
  emptyLane: { gap: 12, alignItems: "flex-start" },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  preview: {
    flex: 1,
    borderRadius: RADIUS.xl,
    overflow: "hidden",
    backgroundColor: "#ffffff"
  },
  retry: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  viewer: { flex: 1, gap: 12, paddingHorizontal: 16 },
  viewerHead: { flexDirection: "row", alignItems: "center", gap: 10 }
})
