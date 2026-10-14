"use client"

import { useCallback, useEffect, useState } from "react"
import { type TerminalInfo, getDesktop } from "@/features/desktop"
import { useShortcut } from "@/hooks/use-shortcut"
import { SHORTCUTS } from "@/libs/shortcuts"

const OPEN_KEY = "work.terminal.open"

/**
 * ¿Se ve el panel de la terminal? Se recuerda en este equipo y se alterna con
 * Ctrl+J (⌘J). Solo hay terminal en el escritorio y con un proyecto.
 */
export function useTerminalPanel(folder: string | null) {
  const [bridge, setBridge] = useState(false)
  const [open, setOpen] = useState(false)
  const available = Boolean(folder) && bridge

  // Después de montar: el servidor no sabe si es el escritorio ni lo guardado.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- solo existe en la página
    setBridge(Boolean(getDesktop()?.terminal))
    try {
      setOpen(localStorage.getItem(OPEN_KEY) === "1")
    } catch {
      // Sin almacenamiento: cerrado.
    }
  }, [])

  const toggle = useCallback((next?: boolean) => {
    setOpen((current) => {
      const value = next ?? !current
      try {
        localStorage.setItem(OPEN_KEY, value ? "1" : "0")
      } catch {
        // No se recuerda; igual cambia ahora.
      }
      return value
    })
  }, [])

  useShortcut(SHORTCUTS.terminal, () => toggle(), available)
  return { available, open: available && open, toggle }
}

/**
 * Las pestañas de la terminal de un proyecto. Las consolas viven en Electron:
 * al volver al proyecto (u otra conversación suya) siguen ahí. Si no hay
 * ninguna al abrir el panel, se crea la primera.
 */
export function useTerminals(folder: string | null, open: boolean) {
  const [terminals, setTerminals] = useState<TerminalInfo[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const bridge = getDesktop()?.terminal ?? null

  const create = useCallback(async () => {
    if (!bridge || !folder) return
    const result = await bridge.create({ cwd: folder, cols: 80, rows: 24 })
    if ("error" in result) {
      setError(result.error)
      return
    }
    setError("")
    setTerminals((all) => [...all, result])
    setActiveId(result.id)
  }, [bridge, folder])

  const close = useCallback(
    async (id: string) => {
      await bridge?.kill(id)
      setTerminals((all) => {
        const rest = all.filter((item) => item.id !== id)
        setActiveId((current) =>
          current === id ? (rest.at(-1)?.id ?? null) : current
        )
        return rest
      })
    },
    [bridge]
  )

  // Las que ya había en esta carpeta; la primera si no hay ninguna.
  useEffect(() => {
    if (!bridge || !folder || !open) return
    let cancelled = false
    void bridge.list(folder).then((found) => {
      if (cancelled) return
      setTerminals(found)
      setActiveId((current) =>
        found.some((item) => item.id === current)
          ? current
          : (found.at(-1)?.id ?? null)
      )
      if (found.length === 0) void create()
    })
    return () => {
      cancelled = true
    }
  }, [bridge, folder, open, create])

  // Una consola que terminó (`exit`) queda con su salida y la marca.
  useEffect(() => {
    if (!bridge) return
    return bridge.onExit(({ id }) =>
      setTerminals((all) =>
        all.map((item) => (item.id === id ? { ...item, exited: true } : item))
      )
    )
  }, [bridge])

  return {
    available: Boolean(bridge && folder),
    terminals,
    activeId,
    setActiveId,
    create,
    close,
    error
  }
}
