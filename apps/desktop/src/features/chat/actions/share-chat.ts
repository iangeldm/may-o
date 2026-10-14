"use server"

import { api, apiError } from "@/libs/api/server"

/**
 * Crea el enlace público de una conversación (o devuelve el que ya tiene).
 * Devuelve `shareId` además del error: quien llama arma el enlace con él.
 */
export async function shareChat(
  chatId: string
): Promise<{ error?: string; shareId?: string }> {
  const result = await api
    .post<{ error?: string; shareId?: string }>(`/chats/${chatId}/share`)
    .catch(apiError)
  return result
}
