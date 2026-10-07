"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { deleteAttachments } from "../libs/attachments"

/** Borra TODAS las conversaciones del usuario, con sus mensajes y archivos. */
export async function deleteChats(): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { data: folders } = await supabase.storage
    .from(SITE.storage.bucket)
    .list(user.id)
  for (const folder of folders ?? []) {
    await deleteAttachments(user.id, folder.name)
  }

  const { error } = await supabase.from("chats").delete().eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar las conversaciones." }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: "Se borraron todas tus conversaciones." }
}
