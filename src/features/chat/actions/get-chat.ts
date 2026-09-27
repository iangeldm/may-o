"use server"

import { getSession } from "@/libs/supabase/session"
import type { ChatDetail, PermissionMode } from "../types"

/** Una conversación del usuario, o `null` si no existe o es de otra persona. */
export async function getChat(id: string): Promise<ChatDetail | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data } = await supabase
    .from("chats")
    .select("id, title, permission_mode, project:projects(id, name)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!data) return null
  const { permission_mode, ...chat } = data
  return { ...chat, permissionMode: permission_mode as PermissionMode }
}
