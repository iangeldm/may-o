"use client"

import { useEffect, useState } from "react"

// Al guardar o quitar una clave de este equipo, los selectores se enteran.
const CHANGED = "may-o:local-models"

/** Avisa que cambiaron los proveedores de este equipo. */
export function notifyLocalModelsChanged() {
  window.dispatchEvent(new Event(CHANGED))
}

/** Sube cada vez que cambian (para volver a pedir los modelos locales). */
export function useLocalModelsVersion(): number {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const bump = () => setVersion((value) => value + 1)
    window.addEventListener(CHANGED, bump)
    return () => window.removeEventListener(CHANGED, bump)
  }, [])
  return version
}
