"use client"

import { useState } from "react"
import { deleteChat } from "../actions/delete-chat"
import { moveChatToProject } from "../actions/move-chat-to-project"
import { renameChat } from "../actions/rename-chat"
import type { ChatProject, ChatSummary } from "../types"

/**
 * La lista del sidebar. Si el servidor manda otra (tras guardar algo), la
 * toma sin `useEffect`. `rename`, `remove` y `move` devuelven el error,
 * si hubo; `move` cambia la lista antes de guardar y la devuelve si falla.
 */
export function useChatList(initialChats: ChatSummary[]) {
  const [chats, setChats] = useState(initialChats)
  const [lastInitialChats, setLastInitialChats] = useState(initialChats)
  if (initialChats !== lastInitialChats) {
    setLastInitialChats(initialChats)
    setChats(initialChats)
  }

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
          project: existing?.project ?? project
        },
        ...others
      ]
    })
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

  async function remove(id: string) {
    const { error } = await deleteChat(id)
    if (error) return error

    setChats((current) => current.filter((chat) => chat.id !== id))
  }

  async function move(id: string, project: ChatProject | null) {
    const before = chats
    setChats((current) =>
      current.map((chat) => (chat.id === id ? { ...chat, project } : chat))
    )

    const { error } = await moveChatToProject(id, project?.id ?? null)
    if (error) {
      setChats(before)
      return error
    }
  }

  return { chats, moveToTop, rename, remove, move }
}
