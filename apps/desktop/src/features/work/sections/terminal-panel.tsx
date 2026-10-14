"use client"

import { useRef, useState } from "react"
import type { PointerEvent as ReactPointerEvent } from "react"
import { PlusIcon, SquareTerminalIcon, XIcon } from "lucide-react"
import { ShortcutKeys } from "@/components/shortcut-keys"
import { SHORTCUTS } from "@/libs/shortcuts"
import { cn } from "@/libs/utils"
import { TerminalView } from "../components/terminal-view"
import { useTerminals } from "../hooks/use-terminals"

interface TerminalPanelProps {
  /** La carpeta del proyecto: ahí abren las consolas. */
  folder: string
  onHide: () => void
}

const HEIGHT_KEY = "work.terminal.height"
const MIN_HEIGHT = 140
const DEFAULT_HEIGHT = 280

/**
 * La terminal integrada de Work, abajo de la conversación: pestañas con
 * consolas reales en la carpeta del proyecto. Se arrastra el borde de arriba
 * para cambiar su alto (se recuerda en este equipo).
 */
export function TerminalPanel({ folder, onHide }: TerminalPanelProps) {
  const { terminals, activeId, setActiveId, create, close, error } =
    useTerminals(folder, true)
  const [height, setHeight] = useState(readHeight)
  const drag = useRef<{ startY: number; startHeight: number } | null>(null)

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { startY: event.clientY, startHeight: height }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const max = Math.max(MIN_HEIGHT, window.innerHeight * 0.7)
    const next = drag.current.startHeight + drag.current.startY - event.clientY
    setHeight(Math.round(Math.min(Math.max(next, MIN_HEIGHT), max)))
  }
  const onPointerUp = () => {
    if (!drag.current) return
    drag.current = null
    try {
      localStorage.setItem(HEIGHT_KEY, String(height))
    } catch {
      // Sin almacenamiento: el alto vuelve al de siempre la próxima vez.
    }
  }

  return (
    <section
      aria-label="Terminal"
      style={{ height }}
      className="relative flex shrink-0 flex-col bg-sidebar"
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Cambiar el alto de la terminal"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="absolute inset-x-0 -top-1 z-10 h-2 cursor-row-resize"
      />

      <div className="flex h-10 shrink-0 items-center gap-1 px-3">
        <div
          role="tablist"
          aria-label="Consolas"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {terminals.map((terminal, index) => {
            const selected = terminal.id === activeId
            return (
              <div
                key={terminal.id}
                className={cn(
                  "group flex h-7 shrink-0 items-center rounded-[9px] text-xs transition-colors",
                  selected
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveId(terminal.id)}
                  className="flex h-full items-center gap-1.5 pl-2.5 font-medium"
                >
                  <SquareTerminalIcon className="size-3.5" />
                  {terminal.name}
                  {terminals.length > 1 && (
                    <span className="text-muted-foreground tabular-nums">
                      {index + 1}
                    </span>
                  )}
                  {terminal.exited && (
                    <span className="font-normal text-muted-foreground">
                      · terminó
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void close(terminal.id)}
                  aria-label={`Cerrar ${terminal.name} ${index + 1}`}
                  className="mx-1 rounded-md p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 data-[selected=true]:opacity-100"
                  data-selected={selected}
                >
                  <XIcon className="size-3.5" />
                </button>
              </div>
            )
          })}
          <button
            type="button"
            onClick={() => void create()}
            aria-label="Nueva consola"
            title="Nueva consola"
            className="flex size-7 shrink-0 items-center justify-center rounded-[9px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <PlusIcon className="size-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={onHide}
          aria-label="Ocultar la terminal"
          title="Ocultar la terminal"
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-[9px] px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ShortcutKeys shortcut={SHORTCUTS.terminal} />
          <XIcon className="size-4" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        {terminals.map((terminal) => (
          <TerminalView
            key={terminal.id}
            id={terminal.id}
            active={terminal.id === activeId}
          />
        ))}
        {error && (
          <p
            role="alert"
            className="absolute inset-x-3 top-2 text-sm text-muted-foreground"
          >
            {error}
          </p>
        )}
      </div>
    </section>
  )
}

function readHeight() {
  try {
    const saved = Number(localStorage.getItem(HEIGHT_KEY))
    return saved >= MIN_HEIGHT ? saved : DEFAULT_HEIGHT
  } catch {
    return DEFAULT_HEIGHT
  }
}
