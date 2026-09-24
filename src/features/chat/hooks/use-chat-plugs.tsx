"use client"

import { type ReactNode, createContext, useContext } from "react"
import type { ChatPlugs } from "../types"

const PlugsContext = createContext<ChatPlugs | null>(null)

/**
 * Los enchufes del chat: lo que llega de otras features (voz, herramientas,
 * comandos). Un conector los llena y el chat los usa con `useChatPlugs()`.
 */
export function ChatPlugsProvider({
  plugs,
  children
}: {
  plugs: ChatPlugs
  children: ReactNode
}) {
  return <PlugsContext value={plugs}>{children}</PlugsContext>
}

export function useChatPlugs(): ChatPlugs {
  const plugs = useContext(PlugsContext)
  if (!plugs) throw new Error("Falta ChatPlugsProvider (lo pone el conector).")
  return plugs
}
