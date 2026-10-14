"use client"

import { type KeyboardEvent, useEffect, useRef, useState } from "react"
import { ArrowUpIcon, MicIcon } from "lucide-react"
import { Orb } from "@/components/orb"
import { getDesktop } from "../libs/desktop"

/**
 * El invocador rápido (su propia ventana, transparente y sin marco): el orbe y
 * un cuadro de texto que flotan sobre cualquier app. Enter abre la pregunta en
 * una conversación nueva de May-O; Esc o un clic afuera lo esconden.
 */
export function QuickLauncher() {
  const [text, setText] = useState("")
  // Cambia cada vez que aparece: vuelve a correr la entrada.
  const [shownAt, setShownAt] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const question = text.trim()

  useEffect(
    () =>
      getDesktop()?.onQuickShown(() => {
        setText("")
        setShownAt(Date.now())
        requestAnimationFrame(() => inputRef.current?.focus())
      }),
    []
  )

  function ask() {
    if (!question) return
    getDesktop()?.ask(question)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") getDesktop()?.closeQuick()
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      ask()
    }
  }

  return (
    <main
      className="quick-window flex h-dvh justify-center p-8"
      // Lo transparente alrededor también es la ventana: un clic ahí la cierra.
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) getDesktop()?.closeQuick()
      }}
    >
      <form
        key={shownAt}
        onSubmit={(event) => {
          event.preventDefault()
          ask()
        }}
        className="h-fit w-full animate-summon overflow-hidden rounded-[20px] bg-popover shadow-[0_24px_64px_-16px_rgb(0_0_0/0.4),0_4px_14px_-4px_rgb(0_0_0/0.18)] dark:ring-1 dark:ring-white/8"
      >
        <div className="flex items-start gap-3 py-3 pr-3 pl-4">
          <div
            aria-hidden
            className="shrink-0 py-0.5"
          >
            <Orb
              size={36}
              state={question ? "listening" : "idle"}
            />
          </div>
          <label className="flex min-w-0 flex-1">
            <span className="sr-only">Pregúntale a May-O</span>
            <textarea
              ref={inputRef}
              autoFocus
              rows={1}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Pregúntale a May-O"
              className="field-sizing-content max-h-40 min-h-10 w-full resize-none bg-transparent py-2 text-lg leading-snug outline-none placeholder:text-muted-foreground focus-visible:outline-none"
            />
          </label>
          {!question && (
            <button
              type="button"
              onClick={() => getDesktop()?.wakeAssistant()}
              aria-label="Hablarle a May-O"
              title="Hablarle (Ctrl+Alt+Espacio)"
              className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-muted text-foreground transition-colors hover:bg-muted/70"
            >
              <MicIcon className="size-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={!question}
            aria-label="Preguntar"
            className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-25"
          >
            <ArrowUpIcon className="size-4" />
          </button>
        </div>

        <footer className="flex items-center justify-between gap-4 bg-sidebar px-4 py-2 text-xs text-muted-foreground">
          <span className="truncate">
            Se abre en una conversación nueva, con tu modelo predeterminado.
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <Hint keyLabel="Enter">preguntar</Hint>
            <Hint keyLabel="Esc">cerrar</Hint>
          </span>
        </footer>
      </form>
    </main>
  )
}

function Hint({ keyLabel, children }: { keyLabel: string; children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <kbd className="grid h-5 min-w-5 place-items-center rounded-md bg-muted px-1 font-sans text-[11px] font-medium">
        {keyLabel}
      </kbd>
      {children}
    </span>
  )
}
