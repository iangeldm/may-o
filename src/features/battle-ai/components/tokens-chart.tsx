"use client"

import { type PointerEvent, useEffect, useRef, useState } from "react"
import { formatTokens } from "@/libs/format"
import {
  type ChartSeries,
  type HoverItem,
  axisAnchor,
  endLabels,
  hasWritten,
  niceMax
} from "../libs/chart"
import { formatMs } from "../libs/metrics"
import { pointAt } from "../libs/series"
import { ChartTooltip } from "./chart-tooltip"

const HEIGHT = 240
const PAD = { top: 12, right: 16, bottom: 28, left: 44 }
// Con 4 líneas o menos, cada una lleva su nombre al final (además de la leyenda).
const MAX_DIRECT_LABELS = 4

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
  // Cada línea en el instante bajo el mouse.
  const hover: HoverItem[] = []
  if (hoverT !== null) {
    for (const item of series) {
      const point = pointAt(item.points, hoverT)
      if (point) hover.push({ ...item, point, t: hoverT })
    }
  }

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
            textAnchor="end"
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
        <ChartTooltip
          t={hoverT}
          items={hover}
          side={
            x(hoverT) > width / 2
              ? { right: width - x(hoverT) + 12 }
              : { left: x(hoverT) + 12 }
          }
        />
      )}
    </div>
  )
}

/**
 * Ancho de un elemento, nunca menor que `min`. Devuelve la ref que hay que
 * ponerle.
 */
function useElementWidth<T extends HTMLElement>(initial: number, min: number) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(initial)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(min, entry.contentRect.width))
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [min])

  return { ref, width }
}
