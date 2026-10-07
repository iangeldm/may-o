"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** El nombre de una conversación (a mano o el que escribe la IA). */
export async function renameChat(
  chatId: string,
  title: string
): Promise<ActionResult> {
  const name = title.trim().slice(0, SITE.limits.chat.renameLength)
  if (!name) return { error: "Escribe un nombre." }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("chats")
    .update({ title: name })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos cambiar el nombre." }

  revalidatePath(SITE.routes.chat, "layout")
  return {}
}
