"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Mete una conversación en un proyecto, o la saca con `null`. */
export async function moveChatToProject(
  chatId: string,
  projectId: string | null
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  if (projectId) {
    const { data: project } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .eq("user_id", user.id)
      .maybeSingle()
    if (!project) return { error: "Ese proyecto ya no existe." }
  }

  const { error } = await supabase
    .from("chats")
    .update({ project_id: projectId })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos mover la conversación." }

  revalidatePath(SITE.routes.chat, "layout")
  revalidatePath(SITE.routes.projects, "layout")
  return {}
}
