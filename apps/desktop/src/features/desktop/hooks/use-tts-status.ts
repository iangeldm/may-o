"use client"

import { useEffect, useState } from "react"
import { getDesktop } from "../libs/desktop"
import type { TtsStatus } from "../types"

/** En qué va Piper (descarga de la voz, arranque, listo). `null` fuera del escritorio. */
export function useTtsStatus() {
  const [status, setStatus] = useState<TtsStatus | null>(null)

  useEffect(() => {
    const desktop = getDesktop()
    // Un preload viejo (Electron sin reiniciar) no trae la voz local.
    if (typeof desktop?.ttsStatus !== "function") return
    let active = true
    void desktop.ttsStatus().then((value) => {
      if (active) setStatus(value)
    })
    const stop = desktop.onTtsStatus(setStatus)
    return () => {
      active = false
      stop()
    }
  }, [])

  return status
}
