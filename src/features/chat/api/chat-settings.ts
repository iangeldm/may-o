import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import type { PermissionMode } from "../types"

/*
 * Permisos y enlace público de una conversación (may-o/src/features/chat/
 * actions/set-permission-mode.ts, share-chat.ts, unshare-chat.ts y
 * get-chat-share.ts), con los mismos mensajes.
 */

/**
 * Cambia el modo de permisos de una conversación. Si aún no existe (nueva),
 * no hace nada: el modo viaja con el primer mensaje.
 */
export async function setPermissionMode(
  chatId: string,
  mode: PermissionMode
): Promise<ActionResult> {
  if (mode !== "manual" && mode !== "auto") {
    return { error: "Modo de permisos no válido." }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("chats")
    .update({ permission_mode: mode })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR }
  return {}
}

/** El id del enlace público de una conversación, o `null` si no se comparte. */
export async function getChatShare(chatId: string): Promise<string | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data } = await supabase
    .from("chats")
    .select("share_id")
    .eq("id", chatId)
    .eq("user_id", user.id)
    .maybeSingle()
  return data?.share_id ?? null
}

/** Crea el enlace público de una conversación (o devuelve el que ya tiene). */
export async function shareChat(
  chatId: string
): Promise<{ error?: string; shareId?: string }> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { data: chat } = await supabase
    .from("chats")
    .select("share_id")
    .eq("id", chatId)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!chat) return { error: "Esta conversación aún no está guardada." }
  if (chat.share_id) return { shareId: chat.share_id }

  const shareId = crypto.randomUUID()
  const { error } = await supabase
    .from("chats")
    .update({ share_id: shareId })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos crear el enlace." }
  return { shareId }
}

/** Corta el enlace público: quien lo tenga ya no ve la conversación. */
export async function unshareChat(chatId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("chats")
    .update({ share_id: null })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos dejar de compartirla." }
  return {}
}
