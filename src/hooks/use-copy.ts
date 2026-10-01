"use client"

import { useState } from "react"

// Cuánto se ve "Copiado" después de copiar.
const COPIED_MS = 1500

/** Copia un texto y marca `copied` un momento (para cambiar el ícono). */
export function useCopy() {
  const [copied, setCopied] = useState(false)

  function copy(text: string) {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), COPIED_MS)
  }

  return { copied, copy }
}
