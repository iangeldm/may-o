"use client"

import { useEffect, useRef } from "react"

/**
 * Envía una sola vez el mensaje que llegó en la URL (?q=…, desde el cuadro
 * rápido de un proyecto), en cuanto los modelos cargaron, y lo quita de la
 * URL para que recargar no lo repita. El ref evita el doble envío del modo
 * estricto de React.
 */
export function useInitialPrompt(
  prompt: string | undefined,
  ready: boolean,
  send: (text: string) => void
) {
  const sent = useRef(false)

  useEffect(() => {
    if (!prompt?.trim() || !ready || sent.current) return
    sent.current = true

    const url = new URL(window.location.href)
    url.searchParams.delete("q")
    window.history.replaceState(null, "", url)

    send(prompt)
  }, [prompt, ready, send])
}
