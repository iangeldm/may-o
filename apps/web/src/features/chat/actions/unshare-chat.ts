"use server"

import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Corta el enlace público: quien lo tenga ya no ve la conversación. */
export async function unshareChat(chatId: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/chats/${chatId}/share`)
    .catch(apiError)
  return result
}
