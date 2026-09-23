"use client"

import { useState } from "react"
import { deleteChat } from "../actions/delete-chat"
import { renameChat } from "../actions/rename-chat"
import type { ChatSummary } from "../types"

/**
 * La lista del sidebar. Si el servidor manda otra (tras guardar algo), la
 * toma sin `useEffect`. `rename` y `remove` devuelven el error, si hubo.
 */
export function useChatList(initialChats: ChatSummary[]) {
  const [chats, setChats] = useState(initialChats)
  const [lastInitialChats, setLastInitialChats] = useState(initialChats)
  if (initialChats !== lastInitialChats) {
    setLastInitialChats(initialChats)
    setChats(initialChats)
  }

  function moveToTop(id: string, title: string) {
    setChats((current) => {
      const existing = current.find((chat) => chat.id === id)
      const others = current.filter((chat) => chat.id !== id)
      return [{ id, title: existing?.title ?? title }, ...others]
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

  return { chats, moveToTop, rename, remove }
}
