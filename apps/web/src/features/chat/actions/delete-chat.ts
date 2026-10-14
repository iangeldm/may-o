"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Borra una conversación con sus adjuntos (los mensajes se borran en cascada). */
export async function deleteChat(chatId: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/chats/${chatId}`)
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
