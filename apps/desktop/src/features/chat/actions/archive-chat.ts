"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Saca una conversación del sidebar sin borrarla (o la devuelve con `false`). */
export async function archiveChat(
  chatId: string,
  archived: boolean
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/chats/${chatId}/archive`, { value: archived })
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
