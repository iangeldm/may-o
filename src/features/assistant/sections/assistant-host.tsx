"use client"

import { useEffect } from "react"
import { readLevel } from "@/components/orb"
import { getDesktop } from "@/features/desktop"
import type { ModelInfo } from "@/libs/ai/models"
import { useAssistant } from "../hooks/use-assistant"

/**
 * La ventana escondida del asistente (electron/assistant.ts): no se ve; lo que
 * pasa lo dibujan el HUD y la bandeja.
 */
export function AssistantHost({
  model,
  models
}: {
  /** El predeterminado de la cuenta. */
  model: ModelInfo
  /** Los que se pueden elegir en Configuración → Asistente. */
  models: ModelInfo[]
}) {
  const state = useAssistant(model, models)
  const phase = state?.phase ?? "off"

  // El orbe del HUD sigue las voces (el audio suena aquí, no allá).
  const live =
    phase === "listening" || phase === "speaking" || phase === "confirming"
  useEffect(() => {
    if (!live) return
    const timer = setInterval(() => {
      getDesktop()?.reportLevels({
        ai: readLevel("ai"),
        user: readLevel("user")
      })
    }, 50)
    return () => clearInterval(timer)
  }, [live])

  // Para quien abra esta ventana con las herramientas de desarrollo.
  return (
    <main className="p-4 text-sm text-muted-foreground">
      Asistente: {phase}
    </main>
  )
}
