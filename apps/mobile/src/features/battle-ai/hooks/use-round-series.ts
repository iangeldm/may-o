// Copiado de may-o/src/features/battle-ai/hooks/use-round-series.ts (scripts/sync-shared.mjs). No editar aquí.
"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { messageText } from "@/libs/ai/messages"
import { type ModelInfo, findModel } from "@/libs/ai/models"
import { estimateTokens } from "../libs/metrics"
import {
  START_POINT,
  addPoint,
  closeSeries,
  downsample,
  liveCost
} from "../libs/series"
import type { BattleMessage, BattleRun, SeriesPoint } from "../types"

// Cada cuánto se toma un punto de la gráfica mientras hay modelos corriendo.
const SAMPLE_MS = 250

interface RoundSeries {
  runId: string
  /** Desde cuándo se mide cada modelo (cambia si se reintenta). */
  startedAt: Record<string, number>
  points: Record<string, SeriesPoint[]>
}

/**
 * Tokens y costo de cada modelo en el tiempo: lee los chats cada 250 ms
 * mientras alguno corre.
 */
export function useRoundSeries(
  run: BattleRun | null,
  restarts: Record<string, number>,
  busy: boolean,
  models: ModelInfo[]
): Record<string, SeriesPoint[]> {
  const [series, setSeries] = useState<RoundSeries | null>(null)

  const sample = useEffectEvent((now: number) => {
    if (!run) return
    const inputTokens = estimateTokens(run.instructions + run.prompt)
    setSeries((current) => {
      const same = current?.runId === run.id
      const next: RoundSeries = { runId: run.id, startedAt: {}, points: {} }
      let changed = !same
      for (const id of run.modelIds) {
        // Si el modelo se reintentó, su línea vuelve a empezar.
        const startedAt = restarts[id] ?? run.startedAt
        const previous =
          same && current.startedAt[id] === startedAt
            ? current.points[id]
            : [START_POINT]
        const answer = run.chats[id]?.messages.findLast(
          (message) => message.role === "assistant"
        )
        next.startedAt[id] = startedAt
        next.points[id] = nextLine(previous, answer, {
          t: now - startedAt,
          inputTokens,
          pricing: findModel(models, id).pricing
        })
        if (next.points[id] !== current?.points[id]) changed = true
      }
      return changed ? next : current
    })
  })

  useEffect(() => {
    if (!run) return
    if (!busy) {
      const last = setTimeout(() => sample(Date.now()), 50)
      return () => clearTimeout(last)
    }
    const id = setInterval(() => sample(Date.now()), SAMPLE_MS)
    return () => clearInterval(id)
  }, [run, busy])

  return series?.runId === run?.id ? (series?.points ?? {}) : {}
}

/**
 * Estimada mientras escribe; al terminar, ajustada a los tokens y el costo
 * exactos.
 */
function nextLine(
  previous: SeriesPoint[],
  answer: BattleMessage | undefined,
  now: { t: number; inputTokens: number; pricing: ModelInfo["pricing"] }
): SeriesPoint[] {
  const exact = answer?.metadata?.usage?.outputTokens
  if (exact !== undefined) {
    const cost = answer?.metadata?.cost ?? null
    return downsample(closeSeries(previous, now.t, exact, cost))
  }

  const tokens = estimateTokens(messageText(answer))
  const cost = liveCost(now.pricing, now.inputTokens, tokens)
  return downsample(
    addPoint(previous, { t: now.t, tokens, cost, estimated: true })
  )
}
