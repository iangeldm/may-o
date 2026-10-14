"use client"

import { useEffect, useRef } from "react"
import { type MotionValue, useMotionValueEvent } from "motion/react"
import { cn } from "@/libs/utils"
import { type FieldScene, createFieldScene } from "../../libs/field-scene"

/** Esfera de puntos detrás del orbe: sigue al puntero y se abre con el scroll. */
export function OrbField({
  spread,
  className
}: {
  spread: MotionValue<number>
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<FieldScene | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const start = requestAnimationFrame(() => {
      try {
        sceneRef.current = createFieldScene(canvas)
        sceneRef.current.setSpread(spread.get())
      } catch {}
    })

    const onPointer = (event: PointerEvent) => {
      sceneRef.current?.setPointer(
        (event.clientX / window.innerWidth) * 2 - 1,
        (event.clientY / window.innerHeight) * 2 - 1
      )
    }
    window.addEventListener("pointermove", onPointer, { passive: true })

    return () => {
      cancelAnimationFrame(start)
      window.removeEventListener("pointermove", onPointer)
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [spread])

  useMotionValueEvent(spread, "change", (value) => {
    sceneRef.current?.setSpread(value)
  })

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn("pointer-events-none", className)}
    />
  )
}
