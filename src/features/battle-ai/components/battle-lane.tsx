"use client"

import { type Ref, useEffect, useEffectEvent } from "react"
import type { Chat } from "@ai-sdk/react"
import type { ModelInfo } from "@/libs/ai/models"
import { useBattleLane } from "../hooks/use-battle-lane"
import { isRunning } from "../libs/metrics"
import { estimateTokens } from "../libs/metrics"
import type {
  BattleMessage,
  LaneResult,
  LaneStanding,
  LaneView
} from "../types"
import { LaneCard } from "./lane-card"

interface BattleLaneProps {
  model: ModelInfo
  standing: LaneStanding
  chat: Chat<BattleMessage>
  startedAt: number
  stopped: boolean
  view: LaneView
  scrollRef?: Ref<HTMLDivElement>
  onResult: (result: LaneResult) => void
  onRetry: () => void
}

/**
 * Un modelo en la ronda: sigue su chat y le cuenta su resultado a la batalla.
 */
export function BattleLane({
  model,
  standing,
  chat,
  startedAt,
  stopped,
  view,
  scrollRef,
  onResult,
  onRetry
}: BattleLaneProps) {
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
      scrollRef={scrollRef}
      onRetry={finished && lane.status !== "done" ? onRetry : undefined}
    />
  )
}
