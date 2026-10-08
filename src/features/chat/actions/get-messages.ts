"use server"

import { api } from "@/libs/api/server"
import type { ChatMessage } from "../types"

/** Los mensajes de una conversación, en orden y con los adjuntos firmados. */
export async function getMessages(chatId: string): Promise<ChatMessage[]> {
  return api.get<ChatMessage[]>(`/chats/${chatId}/messages`).catch(() => [])
}
