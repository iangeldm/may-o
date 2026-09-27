"use server"

import { getSession } from "@/libs/supabase/session"
import type { PermissionMode } from "../types"

/**
 * Crea una conversación (en `projectId` si llega). `false` si el id o el
 * proyecto son de otra persona.
 */
export async function createChat(
  id: string,
  title: string,
  projectId: string | null = null,
  permissionMode: PermissionMode = "manual"
): Promise<boolean> {
  const { supabase, user } = await getSession()
  if (!user) return false

  if (projectId) {
    const { data: project } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .eq("user_id", user.id)
      .maybeSingle()
    if (!project) return false
  }

  const { error } = await supabase.from("chats").insert({
    id,
    title,
    project_id: projectId,
    permission_mode: permissionMode === "auto" ? "auto" : "manual"
  })
  return !error
}
