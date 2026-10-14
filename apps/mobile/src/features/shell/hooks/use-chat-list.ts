import { useState } from "react"
import {
  archiveChat,
  deleteChat,
  moveChatToProject,
  pinChat,
  renameChat
} from "@/features/chat/api/chats"
import type { ChatProject, ChatSummary } from "../types"

/**
 * Port de may-o/src/features/shell/hooks/use-chat-list.ts. `move` y `pin`
 * cambian la lista antes de guardar y la devuelven si falla.
 */
export function useChatList() {
  const [chats, setChats] = useState<ChatSummary[]>([])

  function moveToTop(
    id: string,
    title: string,
    project: ChatProject | null = null
  ) {
    setChats((current) => {
      const existing = current.find((chat) => chat.id === id)
      const others = current.filter((chat) => chat.id !== id)
      return [
        {
          id,
          title: existing?.title ?? title,
          project: existing?.project ?? project,
          pinned: existing?.pinned ?? false
        },
        ...others
      ]
    })
  }

  // Cambia una conversación al instante; si el servidor falla, la devuelve.
  async function update(
    id: string,
    change: Partial<ChatSummary>,
    save: () => Promise<{ error?: string }>
  ) {
    const before = chats
    setChats((current) =>
      current.map((chat) => (chat.id === id ? { ...chat, ...change } : chat))
    )

    const { error } = await save()
    if (error) {
      setChats(before)
      return error
    }
  }

  async function rename(id: string, title: string) {
    const { error } = await renameChat(id, title)
    if (error) return error

    setChats((current) =>
      current.map((chat) =>
        chat.id === id ? { ...chat, title: title.trim() } : chat
      )
    )
  }

  // Borrar y archivar la sacan de la lista.
  async function drop(id: string, save: () => Promise<{ error?: string }>) {
    const { error } = await save()
    if (error) return error

    setChats((current) => current.filter((chat) => chat.id !== id))
  }

  // Solo en pantalla: el título que la IA va escribiendo (el servidor lo guarda).
  function showTitle(id: string, title: string) {
    setChats((current) =>
      current.map((chat) => (chat.id === id ? { ...chat, title } : chat))
    )
  }

  return {
    chats,
    setChats,
    moveToTop,
    showTitle,
    rename,
    remove: (id: string) => drop(id, () => deleteChat(id)),
    archive: (id: string) => drop(id, () => archiveChat(id, true)),
    move: (id: string, project: ChatProject | null) =>
      update(id, { project }, () => moveChatToProject(id, project?.id ?? null)),
    pin: (id: string, pinned: boolean) =>
      update(id, { pinned }, () => pinChat(id, pinned))
  }
}
