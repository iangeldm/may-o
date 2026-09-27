"use server"

import { getSession } from "@/libs/supabase/session"
import { signAttachments } from "../libs/attachments"
import type { ChatMessage } from "../types"

/** Los mensajes de una conversación, en orden y con los adjuntos firmados. */
export async function getMessages(chatId: string): Promise<ChatMessage[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("messages")
    .select("id, role, parts, metadata, created_at")
    .eq("chat_id", chatId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })

  const messages = (data ?? []).map((row) => ({
    id: row.id,
    role: row.role as ChatMessage["role"],
    parts: row.parts as ChatMessage["parts"],
    metadata: {
      ...(row.metadata as ChatMessage["metadata"]),
      createdAt: row.created_at
    }
  }))

  return signAttachments(messages)
}
