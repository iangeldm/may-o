"use client"

import { useEffect, useState } from "react"
import { getDesktop } from "../libs/desktop"
import type { SttStatus } from "../types"

/** En qué va whisper local (descarga, arranque, listo). `null` fuera del escritorio. */
export function useSttStatus() {
  const [status, setStatus] = useState<SttStatus | null>(null)

  useEffect(() => {
    const desktop = getDesktop()
    if (!desktop) return
    let active = true
    void desktop.sttStatus().then((value) => {
      if (active) setStatus(value)
    })
    const stop = desktop.onSttStatus(setStatus)
    return () => {
      active = false
      stop()
    }
  }, [])

  return status
}
