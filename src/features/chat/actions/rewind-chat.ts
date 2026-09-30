"use server"

import type { FileUIPart } from "ai"
import { getSession } from "@/libs/supabase/session"

/**
 * Al editar un mensaje: lo borra junto con todo lo que vino después y devuelve
 * sus adjuntos guardados (el navegador solo tiene URLs firmadas que vencen).
 */
export async function rewindChat(
  chatId: string,
  messageId: string
): Promise<FileUIPart[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data: edited } = await supabase
    .from("messages")
    .select("parts, created_at")
    .eq("id", messageId)
    .eq("chat_id", chatId)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!edited) return []

  await supabase
    .from("messages")
    .delete()
    .eq("chat_id", chatId)
    .eq("user_id", user.id)
    .gte("created_at", edited.created_at)

  const parts = edited.parts as { type: string }[]
  return parts.filter((part): part is FileUIPart => part.type === "file")
}
