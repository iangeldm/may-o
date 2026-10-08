"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Fija una conversación arriba del sidebar (o la suelta con `false`). */
export async function pinChat(
  chatId: string,
  pinned: boolean
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/chats/${chatId}/pin`, { value: pinned })
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
