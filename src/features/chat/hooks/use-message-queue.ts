"use client"

import { useState } from "react"
import type { FileUIPart } from "ai"
import type { QueuedMessage } from "../types"

/** Cola de mensajes escritos mientras la IA responde. */
export function useMessageQueue() {
  const [queue, setQueue] = useState<QueuedMessage[]>([])

  function add(text: string, files: FileUIPart[], skillId?: string) {
    setQueue([...queue, { id: crypto.randomUUID(), text, files, skillId }])
  }

  function remove(id: string) {
    setQueue(queue.filter((item) => item.id !== id))
  }

  function takeNext(): QueuedMessage | undefined {
    const [next, ...rest] = queue
    if (next) setQueue(rest)
    return next
  }

  return { queue, add, remove, takeNext }
}
