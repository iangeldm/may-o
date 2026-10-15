"use client"

import { useEffect, useRef } from "react"
import { getDesktop } from "@/features/desktop"
import { SHORTCUTS, matchesShortcut } from "@/libs/shortcuts"
import { cn } from "@/libs/utils"
import "@xterm/xterm/css/xterm.css"

interface TerminalViewProps {
  id: string
  /** Solo la pestaña activa se ve (las otras siguen vivas, escondidas). */
  active: boolean
}

// Colores ANSI legibles sobre el fondo claro (en oscuro, los de xterm).
const LIGHT_ANSI = {
  black: "#0a0a0a",
  red: "#c42b1c",
  green: "#17803d",
  yellow: "#9a5b00",
  blue: "#1f5fd1",
  magenta: "#8e3fb5",
  cyan: "#0f7a8a",
  white: "#5c5c5c",
  brightBlack: "#5c5c5c",
  brightRed: "#c42b1c",
  brightGreen: "#17803d",
  brightYellow: "#9a5b00",
  brightBlue: "#1f5fd1",
  brightMagenta: "#8e3fb5",
  brightCyan: "#0f7a8a",
  brightWhite: "#0a0a0a"
}

/**
 * Una consola de la terminal integrada: xterm.js en la página, el proceso en
 * Electron. Al montarse muestra lo que ya había escrito (cambiar de
 * conversación no la cierra) y sigue su tamaño con el panel.
 */
export function TerminalView({ id, active }: TerminalViewProps) {
  const host = useRef<HTMLDivElement>(null)
  const fitRef = useRef<(() => void) | null>(null)
  const focusRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const element = host.current
    const bridge = getDesktop()?.terminal
    if (!element || !bridge) return
    let disposed = false
    const cleanups: (() => void)[] = []

    void (async () => {
      // xterm toca `window`: se carga solo en la página.
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import("@xterm/xterm"),
        import("@xterm/addon-fit")
      ])
      if (disposed) return
      const terminal = new Terminal({
        fontFamily: getComputedStyle(element).fontFamily,
        fontSize: 13,
        lineHeight: 1.25,
        cursorBlink: true,
        allowProposedApi: false,
        scrollback: 5000,
        theme: themeFor(element)
      })
      const fit = new FitAddon()
      terminal.loadAddon(fit)
      terminal.open(element)
      // xterm se come Ctrl+J (salto de línea): esa tecla esconde el panel.
      terminal.attachCustomKeyEventHandler(
        (event) => !matchesShortcut(event, SHORTCUTS.terminal)
      )

      const resize = () => {
        // Escondida mide 0: no se ajusta hasta que se vea.
        if (!element.offsetWidth || !element.offsetHeight) return
        fit.fit()
        bridge.resize(id, terminal.cols, terminal.rows)
      }
      fitRef.current = resize
      focusRef.current = () => terminal.focus()

      terminal.write(await bridge.output(id))
      if (disposed) return
      cleanups.push(
        bridge.onData((event) => {
          if (event.id === id) terminal.write(event.data)
        })
      )
      const input = terminal.onData((data) => bridge.write(id, data))
      cleanups.push(() => input.dispose())

      // Lo que se teclea es de la consola (Ctrl+K, Ctrl+R…), no atajos de
      // la app; salvo el que esconde la terminal.
      const keys = (event: KeyboardEvent) => {
        if (!matchesShortcut(event, SHORTCUTS.terminal)) event.stopPropagation()
      }
      element.addEventListener("keydown", keys)
      cleanups.push(() => element.removeEventListener("keydown", keys))

      const observer = new ResizeObserver(() => resize())
      observer.observe(element)
      cleanups.push(() => observer.disconnect())

      // El tema de la app cambia la clase .dark de <html>.
      const themes = new MutationObserver(() => {
        terminal.options.theme = themeFor(element)
      })
      themes.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"]
      })
      cleanups.push(() => themes.disconnect())

      cleanups.push(() => terminal.dispose())
      resize()
      if (active) terminal.focus()
    })()

    return () => {
      disposed = true
      fitRef.current = null
      focusRef.current = null
      for (const cleanup of cleanups) cleanup()
    }
    // `active` solo importa al crearla; luego lo maneja el efecto de abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (!active) return
    fitRef.current?.()
    focusRef.current?.()
  }, [active])

  return (
    <div
      ref={host}
      className={cn(
        "absolute inset-0 px-3 pt-1 pb-2 font-mono",
        !active && "invisible"
      )}
    />
  )
}

/** Los colores de la app (el fondo es el del sidebar: la misma superficie). */
function themeFor(element: HTMLElement) {
  const styles = getComputedStyle(element)
  const token = (name: string) => styles.getPropertyValue(name).trim()
  const dark = document.documentElement.classList.contains("dark")
  return {
    ...(dark ? {} : LIGHT_ANSI),
    background: token("--sidebar"),
    foreground: token("--foreground"),
    cursor: token("--foreground"),
    cursorAccent: token("--sidebar"),
    selectionBackground: dark ? "#ffffff33" : "#0a0a0a26"
  }
}
