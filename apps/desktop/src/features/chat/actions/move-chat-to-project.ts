"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Mete una conversación en un proyecto, o la saca con `null`. */
export async function moveChatToProject(
  chatId: string,
  projectId: string | null
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/chats/${chatId}/move`, { projectId })
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  revalidatePath(SITE.routes.projects, "layout")
  return result
}
