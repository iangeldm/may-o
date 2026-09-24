"use client"

import { useEffect, useRef, useState } from "react"
import { createCoreScene } from "@/components/orb/libs/core-scene"
import { createPlasmaScene } from "@/components/orb/libs/plasma-scene"
import { createSphereScene } from "@/components/orb/libs/sphere-scene"
import type { OrbScene, OrbState, OrbVariant } from "@/components/orb/types"
import { cn } from "@/libs/utils"

const SCENES: Record<OrbVariant, (canvas: HTMLCanvasElement) => OrbScene> = {
  plasma: createPlasmaScene,
  core: createCoreScene,
  sphere: createSphereScene
}

interface OrbProps {
  state?: OrbState
  variant?: OrbVariant
  /** Lado en píxeles (sin `size` ni `className`: 64 px). */
  size?: number
  className?: string
}

/**
 * El orbe de May-O (three.js): se anima según `state` y la voz.
 * La escena se crea un cuadro después de montar, para que el montaje de
 * prueba de React (Strict Mode) no gaste un contexto WebGL. Sin WebGL: CSS.
 */
export function Orb({
  state = "idle",
  variant = "plasma",
  size,
  className
}: OrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<OrbScene | null>(null)
  const [failed, setFailed] = useState(false)

  const stateRef = useRef(state)
  const variantRef = useRef(variant)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const start = requestAnimationFrame(() => {
      try {
        sceneRef.current = SCENES[variantRef.current](canvas)
        sceneRef.current.setState(stateRef.current)
      } catch {
        setFailed(true)
      }
    })
    return () => {
      cancelAnimationFrame(start)
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [])

  useEffect(() => {
    stateRef.current = state
    sceneRef.current?.setState(state)
  }, [state])

  return (
    <div
      aria-hidden
      className={cn("relative size-16 shrink-0", className)}
      style={size ? { width: size, height: size } : undefined}
    >
      {failed ? (
        <div className="absolute inset-[20%] rounded-full bg-[radial-gradient(circle_at_50%_45%,#5b7ff5_0,#3450d8_75%)] shadow-[0_0_0_1px_#87a3ff99,0_0_14px_#5b7ff566]" />
      ) : (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 size-full"
        />
      )}
    </div>
  )
}
