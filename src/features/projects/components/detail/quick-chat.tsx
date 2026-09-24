"use client"

import { type FormEvent, type KeyboardEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowUpIcon, LoaderCircleIcon } from "lucide-react"
import { SITE } from "@/config/site"

/**
 * Cuadro rápido del proyecto: lo que escribes abre una conversación nueva
 * dentro del proyecto y se envía sola; la respuesta llega en el chat.
 * Enter envía; Shift+Enter hace un salto de línea.
 */
export function QuickChat({
  projectId,
  projectName
}: {
  projectId: string
  projectName: string
}) {
  const router = useRouter()
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const ready = text.trim().length > 0 && !sending

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!ready) return
    setSending(true)
    const query = new URLSearchParams({ project: projectId, q: text.trim() })
    router.push(`${SITE.routes.chat}?${query}`)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return
    event.preventDefault()
    submit()
  }

  return (
    <form
      onSubmit={submit}
      className="flex items-end gap-3 rounded-[20px] bg-background py-3 pr-3 pl-5 shadow-sm transition-shadow focus-within:shadow-md"
    >
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        aria-label={`Escribe para empezar una conversación en ${projectName}`}
        placeholder={`Pregunta algo en ${projectName}…`}
        rows={1}
        disabled={sending}
        className="field-sizing-content max-h-48 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
      />
      <button
        type="submit"
        disabled={!ready}
        aria-label="Enviar"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-25"
      >
        {sending ? (
          <LoaderCircleIcon className="size-4 animate-spin" />
        ) : (
          <ArrowUpIcon className="size-4" />
        )}
      </button>
    </form>
  )
}
