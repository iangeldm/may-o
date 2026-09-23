import { useState } from "react"
import { type MotionValue, useMotionValueEvent } from "motion/react"
import { progressBetween, stageAt } from "../libs/demo"
import type { DemoStage } from "../types"

/** Cuántas letras o palabras se ven entre `start` y `end` del scroll. */
export function useRevealCount(
  progress: MotionValue<number>,
  start: number,
  end: number,
  total: number
): number {
  const countAt = (value: number) =>
    Math.round(progressBetween(value, start, end) * total)
  const [count, setCount] = useState(() => countAt(progress.get()))

  useMotionValueEvent(progress, "change", (value) => {
    const next = countAt(value)
    setCount((current) => (current === next ? current : next))
  })

  return count
}

/** En qué parte de la demo vamos (solo re-renderiza al cambiar de tramo). */
export function useDemoStage(progress: MotionValue<number>): DemoStage {
  const [stage, setStage] = useState(() => stageAt(progress.get()))

  useMotionValueEvent(progress, "change", (value) => {
    const next = stageAt(value)
    setStage((current) => (current === next ? current : next))
  })

  return stage
}
