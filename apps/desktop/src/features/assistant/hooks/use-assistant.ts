"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  type AssistantHudState,
  getDesktop,
  useDesktopSettings
} from "@/features/desktop"
import { useVoiceSetting } from "@/features/voice"
import type { ModelInfo } from "@/libs/ai/models"
import { recordVoiceTurn } from "../actions/record-voice-turn"
import {
  type AssistantConfig,
  AssistantController
} from "../libs/assistant-controller"

/**
 * Crea el asistente una vez (libs/assistant-controller.ts) y le pasa los
 * ajustes al cambiar. Su estado va al HUD y la bandeja; cada turno, a Pulso.
 */
export function useAssistant(fallback: ModelInfo, models: ModelInfo[]) {
  const [settings] = useDesktopSettings()
  // El elegido para el asistente; si ya no está (o no hay), el de la cuenta.
  const model =
    models.find((item) => item.id === settings?.assistantModel) ?? fallback
  const [micId] = useVoiceSetting("mic")
  const [language] = useVoiceSetting("language")
  const [voiceId] = useVoiceSetting("voice")
  const [echo] = useVoiceSetting("echo")
  const [noise] = useVoiceSetting("noise")
  const [gain] = useVoiceSetting("gain")
  const micProcessing = `${echo}/${noise}/${gain}`
  const [state, setState] = useState<AssistantHudState | null>(null)
  const controllerRef = useRef<AssistantController | null>(null)
  const configRef = useRef<AssistantConfig | null>(null)

  const wakeWord = settings?.wakeWord
  const sensitivity = settings?.wakeSensitivity
  const wakeModel = settings?.wakeModel ?? true
  const workspace = settings?.assistantWorkspace ?? ""
  const earcons = settings?.earcons ?? true
  const listenMs = (settings?.listenSeconds ?? 6) * 1000
  const followUpMs = (settings?.followUpSeconds ?? 8) * 1000
  const ready = settings !== null
  const words = settings?.vocabulary ?? ""
  const apps = useAppNames()
  const vocabulary = useMemo(
    () => ({
      apps,
      words: words
        .split(/[\n,;]+/)
        .map((word) => word.trim())
        .filter(Boolean)
    }),
    [apps, words]
  )

  // Los ajustes van al asistente (y se guardan para crearlo con ellos).
  useEffect(() => {
    if (wakeWord === undefined || sensitivity === undefined) return
    const config = {
      model,
      fallbackModel: fallback.id === model.id ? null : fallback,
      wakeWord,
      sensitivity,
      wakeModel,
      micId,
      language,
      voiceId,
      workspace,
      micProcessing,
      earcons,
      listenMs,
      followUpMs,
      vocabulary
    }
    configRef.current = config
    controllerRef.current?.configure(config)
  }, [
    model,
    fallback,
    wakeWord,
    sensitivity,
    wakeModel,
    micId,
    language,
    voiceId,
    workspace,
    micProcessing,
    earcons,
    listenMs,
    followUpMs,
    vocabulary
  ])

  // Se crea una vez, cuando llegan los ajustes del equipo.
  useEffect(() => {
    const config = configRef.current
    if (!ready || !config) return
    const created = new AssistantController(config, {
      onState: (next) => {
        setState(next)
        getDesktop()?.reportAssistant(next)
      },
      onTurn: (clock, chatId) => {
        const { sent, ...turn } = clock.record()
        void recordVoiceTurn({ ...turn, chatId: sent ? chatId : null })
      }
    })
    controllerRef.current = created
    void created.syncEar()
    const stop = getDesktop()?.onAssistantCommand(
      (command) => void created.command(command)
    )
    return () => {
      stop?.()
      created.dispose()
      controllerRef.current = null
    }
  }, [ready])

  return state
}

/** Las apps instaladas, una vez (el menú Inicio cambia poco). */
function useAppNames() {
  const [apps, setApps] = useState<string[]>([])
  useEffect(() => {
    void getDesktop()
      ?.appNames()
      .then(setApps)
      .catch(() => undefined)
  }, [])
  return apps
}
