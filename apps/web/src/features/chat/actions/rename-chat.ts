"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** El nombre de una conversación (a mano o el que escribe la IA). */
export async function renameChat(
  chatId: string,
  title: string
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>(`/chats/${chatId}`, { title })
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
