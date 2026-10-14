"use client"

import { useEffect, useEffectEvent } from "react"
import { type Shortcut, matchesShortcut } from "@/libs/shortcuts"

/** Llama a `onPress` cuando se presiona el atajo en cualquier parte de la página. */
export function useShortcut(
  shortcut: Shortcut,
  onPress: (event: KeyboardEvent) => void,
  enabled = true
) {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (!matchesShortcut(event, shortcut)) return
    event.preventDefault()
    onPress(event)
  })

  useEffect(() => {
    if (!enabled) return
    window.addEventListener("keydown", press)
    return () => window.removeEventListener("keydown", press)
  }, [enabled])
}
