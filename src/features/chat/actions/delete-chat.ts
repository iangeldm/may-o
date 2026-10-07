"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { deleteAttachments } from "../libs/attachments"

/** Borra una conversación con sus adjuntos (los mensajes se borran en cascada). */
export async function deleteChat(chatId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  await deleteAttachments(user.id, chatId)

  const { error } = await supabase
    .from("chats")
    .delete()
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar la conversación." }

  revalidatePath(SITE.routes.chat, "layout")
  return {}
}
