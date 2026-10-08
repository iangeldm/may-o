"use server"

import { api } from "@/libs/api/server"
import type { ChatDetail } from "../types"

/** Una conversación del usuario, o `null` si no existe o es de otra persona. */
export async function getChat(id: string): Promise<ChatDetail | null> {
  return api.get<ChatDetail | null>(`/chats/${id}`).catch(() => null)
}
