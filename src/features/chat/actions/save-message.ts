"use server"

import type { Json } from "@/libs/supabase/database.types"
import { getSession } from "@/libs/supabase/session"
import type { ChatMessage } from "../types"

/** Guarda un mensaje (o lo reemplaza si ya existe) y sube el chat arriba. */
export async function saveMessage(
  chatId: string,
  message: ChatMessage
): Promise<void> {
  const { supabase, user } = await getSession()
  if (!user) return

  await supabase.from("messages").upsert({
    id: message.id,
    chat_id: chatId,
    role: message.role,
    parts: message.parts as Json,
    metadata: (message.metadata ?? null) as Json
  })

  await supabase
    .from("chats")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", chatId)
    .eq("user_id", user.id)
}
