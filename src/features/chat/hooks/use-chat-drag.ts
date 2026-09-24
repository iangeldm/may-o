"use client"

import { type DragEvent, useState } from "react"

// Tipo propio del arrastre: así los proyectos solo aceptan conversaciones.
const CHAT_TYPE = "application/x-may-o-chat"
// Destino "fuera de todo proyecto" (la lista de conversaciones).
const NO_PROJECT = "none"

/**
 * Arrastrar conversaciones del sidebar a un proyecto (o a la lista, para
 * sacarlas del suyo). `draggable(chatId)` va en cada conversación y
 * `dropTarget(projectId)` en cada destino; `onMove` hace el cambio.
 */
export function useChatDrag(
  onMove: (chatId: string, projectId: string | null) => void
) {
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)

  function reset() {
    setDraggedId(null)
    setOver(null)
  }

  function draggable(chatId: string) {
    return {
      draggable: true,
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.setData(CHAT_TYPE, chatId)
        event.dataTransfer.effectAllowed = "move"
        setDraggedId(chatId)
      },
      onDragEnd: reset
    }
  }

  function dropTarget(projectId: string | null) {
    const key = projectId ?? NO_PROJECT

    return {
      onDragOver: (event: DragEvent) => {
        if (!event.dataTransfer.types.includes(CHAT_TYPE)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = "move"
        setOver(key)
      },
      onDragLeave: (event: DragEvent) => {
        const next = event.relatedTarget
        if (next instanceof Node && event.currentTarget.contains(next)) return
        setOver((current) => (current === key ? null : current))
      },
      onDrop: (event: DragEvent) => {
        const chatId = event.dataTransfer.getData(CHAT_TYPE)
        event.preventDefault()
        reset()
        if (chatId) onMove(chatId, projectId)
      }
    }
  }

  return {
    draggedId,
    isOver: (projectId: string | null) => over === (projectId ?? NO_PROJECT),
    draggable,
    dropTarget
  }
}

/** Lo que devuelve `useChatDrag` (lo reciben las piezas del sidebar). */
export type ChatDrag = ReturnType<typeof useChatDrag>
