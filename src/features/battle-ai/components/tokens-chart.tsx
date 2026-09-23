"use client"

import { type PointerEvent, useState } from "react"
import { formatCost, formatTokens } from "@/libs/format"
import { useElementWidth } from "../hooks/use-element-width"
import { formatMs, formatSpeed } from "../libs/metrics"
import { pointAt } from "../libs/series"
import type { LaneResult, SeriesPoint } from "../types"

const HEIGHT = 240
const PAD = { top: 12, right: 16, bottom: 28, left: 44 }
// Con 4 líneas o menos, cada una lleva su nombre al final (además de la leyenda).
const MAX_DIRECT_LABELS = 4

export interface ChartSeries {
  id: string
  name: string
  color: string
  points: SeriesPoint[]
  /** Cómo le fue (para el estado y la velocidad del tooltip). */
  result?: LaneResult
}

/**
 * Tokens de salida de cada modelo a lo largo del tiempo, en vivo. Una línea
 * por modelo en su color; al pasar el mouse, una guía vertical con un punto
 * en cada línea y, para cada modelo en ese instante: tokens, costo,
 * velocidad y si ya había terminado (`~` = aproximado).
 */
export function TokensChart({ series }: { series: ChartSeries[] }) {
  const { ref: boxRef, width } = useElementWidth<HTMLDivElement>(640, 280)
  const [hoverT, setHoverT] = useState<number | null>(null)

  const all = series.flatMap((item) => item.points)
  const maxT = Math.max(1000, ...all.map((point) => point.t))
  const maxTokens = niceMax(Math.max(10, ...all.map((point) => point.tokens)))
  const plotW = width - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (t: number) => PAD.left + (t / maxT) * plotW
  const y = (tokens: number) => PAD.top + plotH - (tokens / maxTokens) * plotH

  function onMove(event: PointerEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / box.width
    setHoverT(Math.min(Math.max(ratio, 0), 1) * maxT)
  }

  const labels =
    series.length <= MAX_DIRECT_LABELS ? endLabels(series, x, y) : []
  const hover =
    hoverT === null
      ? []
      : series.flatMap((item) => {
          const point = pointAt(item.points, hoverT)
          return point ? [{ ...item, point, t: hoverT }] : []
        })

  return (
    <div
      ref={boxRef}
      className="relative w-full"
    >
      <svg
        role="img"
        aria-label="Tokens de salida de cada modelo a lo largo del tiempo"
        width={width}
        height={HEIGHT}
        className="block overflow-visible"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((step) => (
          <g key={`y${step}`}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(step * maxTokens)}
              y2={y(step * maxTokens)}
              className="stroke-muted"
              strokeDasharray={step ? "2 4" : undefined}
            />
            <text
              x={PAD.left - 8}
              y={y(step * maxTokens)}
              dy="0.32em"
              textAnchor="end"
              className="fill-muted-foreground text-[11px] tabular-nums"
            >
              {formatTokens(Math.round(step * maxTokens))}
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((step) => (
          <text
            key={`x${step}`}
            x={x(step * maxT)}
            y={HEIGHT - 8}
            textAnchor={axisAnchor(step)}
            className="fill-muted-foreground text-[11px] tabular-nums"
          >
            {formatMs(step * maxT)}
          </text>
        ))}

        {series.map((item) => {
          const last = item.points.at(-1)
          return (
            <g key={item.id}>
              <polyline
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
                <circle
                  cx={x(last.t)}
                  cy={y(last.tokens)}
                  r={4}
                  fill={item.color}
                  className="stroke-background"
                  strokeWidth={2}
                />
              )}
            </g>
          )
        })}

        {labels.map((label) => (
          <text
            key={label.id}
            x={label.x}
            y={label.y}
            dy="0.32em"
            textAnchor={label.anchor}
            className="fill-foreground text-[11px] font-medium"
          >
            {label.name}
          </text>
        ))}

        {hover.filter(hasWritten).map((item) => (
          <circle
            key={item.id}
            cx={x(item.t)}
            cy={y(item.point.tokens)}
            r={3.5}
            fill={item.color}
            className="stroke-background"
            strokeWidth={2}
          />
        ))}
        {hoverT !== null && (
          <line
            x1={x(hoverT)}
            x2={x(hoverT)}
            y1={PAD.top}
            y2={PAD.top + plotH}
            className="stroke-muted-foreground"
            strokeDasharray="3 3"
          />
        )}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={plotW}
          height={plotH}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHoverT(null)}
        />
      </svg>

      {hoverT !== null && (
        <div
          role="status"
          className="pointer-events-none absolute top-2 z-10 w-60 rounded-xl bg-background p-3 text-xs shadow-md"
          style={
            x(hoverT) > width / 2
              ? { right: width - x(hoverT) + 12 }
              : { left: x(hoverT) + 12 }
          }
        >
          <p className="mb-2 font-medium text-muted-foreground tabular-nums">
            A los {formatMs(hoverT)}
          </p>
          <ul className="flex flex-col gap-2">
            {hover.map((item) => (
              <li key={item.id}>
                <p className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: item.color }}
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {item.name}
                  </span>
                  <span className="text-muted-foreground">{stateAt(item)}</span>
                </p>
                {showsFigures(item) && (
                  <p className="ml-3.5 text-muted-foreground tabular-nums">
                    {item.point.estimated ? "~" : ""}
                    {formatTokens(item.point.tokens)} tokens ·{" "}
                    {item.point.cost === null
                      ? "sin precio"
                      : formatCost(item.point.cost)}{" "}
                    · {speedAt(item)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** El primer rótulo del eje X va a la izquierda y el último a la derecha. */
function axisAnchor(step: number): "start" | "middle" | "end" {
  if (step === 0) return "start"
  if (step === 1) return "end"
  return "middle"
}

/** Un tope redondo para el eje: 3.240 → 4.000. */
function niceMax(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value))
  const steps = [1, 2, 2.5, 5, 10]
  return (steps.find((step) => step * power >= value) ?? 10) * power
}

interface HoverItem extends ChartSeries {
  point: SeriesPoint
  t: number
}

/** ¿Ya había terminado en ese instante? */
function isOver(item: HoverItem): boolean {
  const end = item.points.at(-1)
  return item.result?.status === "done" && end !== undefined && item.t >= end.t
}

/** ¿Ya había escrito algo en ese instante? (si no, solo se ve su estado). */
function hasWritten(item: HoverItem): boolean {
  return item.point.tokens > 0
}

/** Las cifras solo cuando ya escribía o terminó. */
function showsFigures(item: HoverItem): boolean {
  const state = stateAt(item)
  return state === "escribiendo" || state === "terminó"
}

function stateAt(item: HoverItem): string {
  if (isOver(item)) return "terminó"
  if (item.result?.status === "error" && !hasWritten(item)) return "falló"
  const first = item.result?.firstTokenMs
  if (!hasWritten(item) || (first && item.t < first)) return "esperando"
  return "escribiendo"
}

/**
 * Tokens por segundo en ese instante, desde su primer token. Al terminar,
 * la velocidad exacta.
 */
function speedAt(item: HoverItem): string {
  if (isOver(item) && item.result?.tokensPerSecond) {
    return formatSpeed(item.result.tokensPerSecond)
  }
  const first = item.result?.firstTokenMs
  if (!first || item.t <= first || item.point.tokens === 0) return "— tok/s"
  return "~" + formatSpeed(item.point.tokens / ((item.t - first) / 1000))
}

/**
 * Dónde va el nombre de cada línea: junto a su punto final, sin encimarse con
 * los demás (al menos 14 px de separación vertical). Las que siguen en 0
 * (esperando o fallidas) no llevan nombre: chocaría con el eje.
 */
function endLabels(
  series: ChartSeries[],
  x: (t: number) => number,
  y: (tokens: number) => number
) {
  const placed = series
    .flatMap((item) => {
      const last = item.points.at(-1)
      return last?.tokens
        ? [{ id: item.id, name: item.name, x: x(last.t), y: y(last.tokens) }]
        : []
    })
    .sort((a, b) => a.y - b.y)
  for (let index = 1; index < placed.length; index += 1) {
    placed[index].y = Math.max(placed[index].y, placed[index - 1].y + 14)
  }
  return placed.map((label) => ({
    ...label,
    x: label.x - 8,
    y: label.y - 10,
    anchor: "end" as const
  }))
}
