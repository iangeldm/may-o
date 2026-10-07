// Copiado de may-o/src/features/battle-ai/hooks/use-battle-lane.ts (scripts/sync-shared.mjs). No editar aquí.
"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { type Chat, useChat } from "@ai-sdk/react"
import { SITE } from "@/config/site"
import { messageText } from "@/libs/ai/messages"
import { answerWarning } from "../libs/answer-warning"
import {
  type Timeline,
  advanceTimeline,
  measurePhases,
  startTimeline
} from "../libs/timeline"
import type { BattleMessage, LaneStatus } from "../types"

// Cada cuánto se refresca el cronómetro mientras el modelo responde.
const TICK_MS = 100
const EMPTY_ANSWER = "El modelo terminó sin escribir nada. Prueba otra vez."

/**
 * Sigue el chat de un modelo y cronometra sus fases desde `startedAt`. Una
 * respuesta vacía cuenta como error.
 */
export function useBattleLane(
  chat: Chat<BattleMessage>,
  startedAt: number,
  stopped: boolean
) {
  const { messages, status, error } = useChat<BattleMessage>({
    chat,
    /* Junta los trozos que llegan de golpe en un solo render: con varios
       modelos escribiendo rápido, un render por trozo supera el límite de React. */
    throttle: SITE.ai.streamThrottleMs
  })
  const [timeline, setTimeline] = useState<Timeline>(() =>
    startTimeline(startedAt)
  )
  const [now, setNow] = useState(startedAt)

  const answer = messages.findLast((message) => message.role === "assistant")
  const text = messageText(answer)
  const reasoning = (answer?.parts ?? []).some(
    (part) => part.type === "reasoning" && part.text.trim() !== ""
  )
  const laneState = laneStatus(status, text !== "", answer, stopped)
  const finished =
    laneState === "done" || laneState === "stopped" || laneState === "error"

  const tick = useEffectEvent((at: number) => {
    setNow(at)
    setTimeline((current) =>
      advanceTimeline(current, at, {
        reasoning,
        text: text !== "",
        finished
      })
    )
  })

  const running = timeline.finishedAt === null
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => tick(Date.now()), TICK_MS)
    return () => clearInterval(id)
  }, [running])

  return {
    text,
    metadata: answer?.metadata,
    error: laneError(laneState, error?.message),
    warning:
      laneState === "done"
        ? answerWarning(text, answer?.metadata?.finishReason)
        : null,
    phases: measurePhases(timeline, now),
    status: laneState
  }
}

/** Traduce el estado de `useChat` al estado que muestra la card. */
function laneStatus(
  status: ReturnType<typeof useChat>["status"],
  hasText: boolean,
  answer: BattleMessage | undefined,
  stopped: boolean
): LaneStatus {
  if (status === "error") return "error"
  if (status === "submitted") return "waiting"
  if (status === "streaming") return hasText ? "writing" : "waiting"
  if (answer?.metadata?.usage) return hasText ? "done" : "error"
  if (answer || stopped) return "stopped"
  return "waiting"
}

/** El error del proveedor, o uno propio si terminó sin escribir nada. */
function laneError(
  status: LaneStatus,
  message: string | undefined
): string | undefined {
  if (message) return message
  if (status === "error") return EMPTY_ANSWER
  return undefined
}
