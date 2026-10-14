"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Borra TODAS las conversaciones del usuario, con sus mensajes y archivos. */
export async function deleteChats(): Promise<ActionResult> {
  const result = await api.delete<ActionResult>("/chats").catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
