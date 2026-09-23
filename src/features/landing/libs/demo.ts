import type { OrbState } from "@/features/may-o"
import type { DemoStage } from "../types"
import { DEMO_TIMELINE } from "./content"

/** Lleva un valor al tramo [0, 1] entre `start` y `end`. */
export function progressBetween(
  value: number,
  start: number,
  end: number
): number {
  return Math.min(Math.max((value - start) / (end - start), 0), 1)
}

export function stageAt(progress: number): DemoStage {
  const { ask, think, answer } = DEMO_TIMELINE
  if (progress < ask[0]) return "intro"
  if (progress < think[0]) return "asking"
  if (progress < answer[0]) return "thinking"
  if (progress < answer[1]) return "answering"
  return "done"
}

export const ORB_BY_STAGE: Record<DemoStage, OrbState> = {
  intro: "idle",
  asking: "listening",
  thinking: "thinking",
  answering: "speaking",
  done: "idle"
}
