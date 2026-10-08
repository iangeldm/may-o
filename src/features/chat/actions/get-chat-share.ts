"use server"

import { api } from "@/libs/api/server"

/** El id del enlace público de una conversación, o `null` si no se comparte. */
export async function getChatShare(chatId: string): Promise<string | null> {
  return api
    .get<{ shareId: string | null }>(`/chats/${chatId}/share`)
    .then((result) => result.shareId)
    .catch(() => null)
}
