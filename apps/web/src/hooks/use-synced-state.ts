"use client"

import { useState } from "react"

/**
 * Un estado que se puede cambiar aquí (p. ej. antes de guardar) y que vuelve a
 * tomar el valor del servidor cuando este llega nuevo. Sin `useEffect`: React
 * lo permite al comparar con el valor anterior durante el render.
 */
export function useSyncedState<T>(fromServer: T) {
  const [value, setValue] = useState(fromServer)
  const [last, setLast] = useState(fromServer)
  if (fromServer !== last) {
    setLast(fromServer)
    setValue(fromServer)
  }
  return [value, setValue] as const
}
