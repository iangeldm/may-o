"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { PlainChat } from "../types"

/**
 * Guarda una tanda de conversaciones traídas de ChatGPT o Claude (ya leídas
 * del archivo en el navegador). Devuelve cuántas se guardaron.
 */
export async function importChats(
  chats: PlainChat[]
): Promise<{ error?: string; imported?: number }> {
  const result = await api
    .post<{ error?: string; imported?: number }>("/chats/import", { chats })
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
