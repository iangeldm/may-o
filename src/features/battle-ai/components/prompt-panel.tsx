"use client"

import { type FormEvent, useState } from "react"
import { SquareIcon, SwordsIcon } from "lucide-react"
import { Switch } from "@/components/switch"
import { SITE } from "@/config/site"

const SUGGESTIONS = [
  "Haz una landing de una cafetería con menú y contacto",
  "Una calculadora con historial de operaciones",
  "Explica la recursión con un ejemplo en JavaScript",
  "Un reloj analógico animado con SVG"
]

interface PromptPanelProps {
  webMode: boolean
  onWebModeChange: (webMode: boolean) => void
  canStart: boolean
  busy: boolean
  onStart: (prompt: string) => void
  onStop: () => void
}

/**
 * El reto: el texto, ideas que lo rellenan, el modo página web y Pelear
 * (también con Ctrl/⌘ + Enter). Mientras corre, el botón detiene la ronda.
 */
export function PromptPanel({
  webMode,
  onWebModeChange,
  canStart,
  busy,
  onStart,
  onStop
}: PromptPanelProps) {
  const [prompt, setPrompt] = useState("")
  const ready = canStart && prompt.trim() !== ""

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (busy) return onStop()
    if (ready) onStart(prompt.trim())
  }

  return (
    <form
      onSubmit={submit}
      aria-labelledby="battle-prompt"
      className="flex flex-col gap-3 rounded-2xl bg-background p-4"
    >
      <h2
        id="battle-prompt"
        className="text-sm font-semibold"
      >
        Reto
      </h2>

      <textarea
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            submit()
          }
        }}
        aria-label="Reto de la batalla"
        placeholder="Escribe el mismo reto para todos: una pregunta, un código, una página web…"
        maxLength={SITE.limits.battle.promptMaxLength}
        rows={4}
        className="min-h-32 w-full resize-y rounded-xl bg-sidebar p-3 text-base leading-relaxed outline-none placeholder:text-muted-foreground focus:bg-muted"
      />

      {!prompt && (
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="font-medium">Ideas:</span>
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setPrompt(suggestion)}
              className="underline decoration-muted-foreground/40 underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground"
            >
              {suggestion}
            </button>
          ))}
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <Switch
            checked={webMode}
            onChange={(event) => onWebModeChange(event.target.checked)}
            disabled={busy}
          />
          <span>
            <span className="font-medium">Página web</span>
            <span className="block text-xs text-muted-foreground">
              Cada modelo entrega una página para la vista previa.
            </span>
          </span>
        </label>

        <button
          type="submit"
          disabled={!busy && !ready}
          className="flex h-10 items-center gap-2 rounded-full bg-foreground pr-2 pl-5 text-sm font-semibold text-background transition-opacity hover:opacity-85 disabled:opacity-25"
        >
          {busy ? (
            <SquareIcon className="size-3.5 fill-current" />
          ) : (
            <SwordsIcon className="size-4" />
          )}
          {busy ? "Detener" : "Pelear"}
          <kbd className="ml-1 rounded-md bg-background/15 px-1.5 py-0.5 font-sans text-[0.6875rem] font-medium">
            Ctrl ↵
          </kbd>
        </button>
      </div>
    </form>
  )
}
