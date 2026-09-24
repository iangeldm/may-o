"use client"

import { type ReactNode, type Ref, useState } from "react"
import { ExternalLinkIcon, Maximize2Icon, RotateCcwIcon } from "lucide-react"
import { ModelMark } from "@/components/models/model-mark"
import { type ModelInfo } from "@/libs/ai/models"
import { formatMs } from "../libs/metrics"
import { openPreviewTab } from "../libs/open-preview"
import { buildPreview, extractCode, hasPreview } from "../libs/preview"
import type { Phases } from "../libs/timeline"
import type { LaneStatus, LaneView, MetricKey } from "../types"
import { LaneContent } from "./lane-content"
import { LaneMetrics } from "./lane-metrics"
import { LaneTabs } from "./lane-tabs"
import { LaneViewer } from "./lane-viewer"

const FENCE = "```"
const ALL_VIEWS: LaneView[] = ["answer", "code", "preview"]

interface LaneCardProps {
  model: ModelInfo
  /** El color del modelo (el mismo de su línea en la gráfica). */
  color: string
  /** Su puesto al terminar bien (1 = el más rápido). */
  place?: number
  /** Cuánto lleva escrito frente al que más lleva (0 a 1). */
  track?: number
  status: LaneStatus
  phases: Phases | null
  text: string
  error?: string
  /** La respuesta terminó pero puede estar incompleta. */
  warning?: string | null
  inputTokens: number | null
  outputTokens: number | null
  tokensPerSecond: number | null
  cost: number | null | undefined
  wins: MetricKey[]
  /** Lo que eligió la barra de resultados para todas las cards. */
  view: LaneView
  /** Caja con scroll que se sincroniza con las demás cards. */
  scrollRef?: Ref<HTMLDivElement>
  onRetry?: () => void
}

/**
 * La card de un modelo, una sola superficie: arriba su pista (una barra de
 * su color que avanza con lo que escribe frente al que va primero); la
 * cabecera con su puesto al terminar, estado y acciones; su marcador; y el
 * resultado sin marcos. La vista la
 * decide la barra de resultados; si pide la página y aún no hay, muestra el
 * código mientras se escribe. Se puede ampliar o abrir la página aparte.
 */
export function LaneCard({
  model,
  color,
  place,
  track = 0,
  status,
  phases,
  text,
  error,
  warning,
  inputTokens,
  outputTokens,
  tokensPerSecond,
  cost,
  wins,
  view,
  scrollRef,
  onRetry
}: LaneCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [viewerView, setViewerView] = useState<LaneView>(view)

  const blocks = extractCode(text)
  const code = (["html", "css", "js"] as const)
    .filter((language) => blocks[language])
    .map((language) => `${FENCE}${language}\n${blocks[language]}${FENCE}`)
    .join("\n\n")
  const canPreview = status === "done" && hasPreview(blocks)
  const shown = shownView(view, canPreview, code !== "")

  function expand() {
    setViewerView(shown)
    setExpanded(true)
  }

  return (
    <article className="flex h-[40rem] min-w-0 flex-col gap-3 rounded-2xl bg-background p-4">
      <div
        aria-hidden
        className="-mt-1 h-1 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${Math.round(track * 100)}%`, background: color }}
        />
      </div>
      <header className="flex items-start gap-3">
        <Place
          place={place}
          color={color}
        />
        <ModelMark
          modelId={model.id}
          provider={model.provider}
          className="size-8 text-xs"
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{model.name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {model.provider}
            <span aria-hidden> · </span>
            <span className={statusTone(status)}>
              {statusLabel(status, phases)}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          {onRetry && (
            <IconButton
              label="Reintentar este modelo"
              onClick={onRetry}
            >
              <RotateCcwIcon className="size-4" />
            </IconButton>
          )}
          {canPreview && (
            <IconButton
              label="Abrir la página en otra pestaña"
              onClick={() => openPreviewTab(buildPreview(blocks), model.name)}
            >
              <ExternalLinkIcon className="size-4" />
            </IconButton>
          )}
          {text && (
            <IconButton
              label="Ver en grande"
              onClick={expand}
            >
              <Maximize2Icon className="size-4" />
            </IconButton>
          )}
        </div>
      </header>

      {(status !== "error" || text !== "") && (
        <LaneMetrics
          phases={phases}
          inputTokens={inputTokens}
          outputTokens={outputTokens}
          tokensPerSecond={tokensPerSecond}
          cost={cost}
          estimated={status === "writing"}
          wins={wins}
        />
      )}

      <div
        ref={scrollRef}
        className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1"
      >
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
      </div>

      <LaneViewer
        model={model}
        open={expanded}
        onOpenChange={setExpanded}
        toolbar={
          <LaneTabs
            views={ALL_VIEWS.filter((item) =>
              item === "preview" ? canPreview : item !== "code" || code !== ""
            )}
            current={shownView(viewerView, canPreview, code !== "")}
            onChange={setViewerView}
            label={`Resultado de ${model.name}`}
          />
        }
      >
        <LaneContent
          view={shownView(viewerView, canPreview, code !== "")}
          text={text}
          code={code}
          blocks={blocks}
          error={error}
          warning={warning}
          status={status}
        />
      </LaneViewer>
    </article>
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

function statusTone(status: LaneStatus): string {
  if (status === "error") return "text-destructive"
  if (status === "waiting" || status === "writing") {
    return "animate-pulse text-foreground"
  }
  return ""
}

function IconButton({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  )
}

/** Su puesto (1.º en tinta) o, mientras no tenga, un punto de su color. */
function Place({ place, color }: { place?: number; color: string }) {
  if (!place) {
    return (
      <span
        aria-hidden
        className="mt-1.5 size-2.5 shrink-0 rounded-full"
        style={{ background: color }}
      />
    )
  }
  return (
    <span
      aria-label={`Puesto ${place}`}
      className={`grid h-8 min-w-8 shrink-0 place-items-center rounded-lg px-1.5 text-sm font-semibold tabular-nums ${
        place === 1 ? "bg-foreground text-background" : "bg-sidebar"
      }`}
    >
      {place}.º
    </span>
  )
}
