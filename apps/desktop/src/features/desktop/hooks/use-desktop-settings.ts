"use client"

import { useEffect, useState } from "react"
import { getDesktop } from "../libs/desktop"
import type { DesktopSettings } from "../types"

/**
 * Los ajustes de este computador (electron/settings.ts), al día en todas las
 * ventanas. `null` mientras cargan o fuera del escritorio.
 */
export function useDesktopSettings() {
  const [settings, setSettings] = useState<DesktopSettings | null>(null)

  useEffect(() => {
    const desktop = getDesktop()
    if (!desktop) return
    let active = true
    void desktop.getSettings().then((value) => {
      if (active) setSettings(value)
    })
    const stop = desktop.onSettings(setSettings)
    return () => {
      active = false
      stop()
    }
  }, [])

  function update(patch: Partial<DesktopSettings>) {
    void getDesktop()?.setSettings(patch)
  }

  return [settings, update] as const
}
