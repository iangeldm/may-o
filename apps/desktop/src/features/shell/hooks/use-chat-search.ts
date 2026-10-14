"use client"

import { useEffect, useState } from "react"
import { type ChatSearchResult } from "@/features/chat"
import { searchChats } from "@/features/chat/actions/search-chats"

// Espera a que dejes de escribir antes de buscar.
const DELAY_MS = 250

/** Busca en tus conversaciones mientras escribes; `null` = buscando. */
export function useChatSearch(query: string) {
  const [results, setResults] = useState<ChatSearchResult[] | null>([])
  const [failed, setFailed] = useState(false)
  const text = query.trim()

  useEffect(() => {
    if (!text) return

    // Si escribes otra letra antes de que llegue, esta respuesta se ignora.
    let current = true
    const timer = setTimeout(async () => {
      setResults(null)
      try {
        const found = await searchChats(text)
        if (current) {
          setResults(found)
          setFailed(false)
        }
      } catch {
        if (current) {
          setResults([])
          setFailed(true)
        }
      }
    }, DELAY_MS)

    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [text])

  return { results: text ? results : [], failed: text ? failed : false }
}
