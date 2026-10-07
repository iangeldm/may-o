"use server"

import { SITE } from "@/config/site"
import { getSession } from "@/libs/supabase/session"
import { answerFacts } from "../libs/messages"
import type { AnswerVersion, ChatMessage } from "../types"

/**
 * Al regenerar: borra la última respuesta (si el último mensaje es de la IA) y
 * devuelve sus versiones, con ella al final, para que la nueva las guarde.
 */
export async function deleteLastAnswer(
  chatId: string
): Promise<AnswerVersion[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data: last } = await supabase
    .from("messages")
    .select("id, role, parts, metadata, created_at")
    .eq("chat_id", chatId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (last?.role !== "assistant") return []

  await supabase.from("messages").delete().eq("id", last.id)

  const { versions = [], ...metadata } = (last.metadata ?? {}) as NonNullable<
    ChatMessage["metadata"]
  >
  const previous: AnswerVersion = {
    ...answerFacts(metadata),
    parts: last.parts as AnswerVersion["parts"],
    createdAt: metadata.createdAt ?? last.created_at
  }
  // Solo las más recientes: cada versión pesa lo mismo que una respuesta.
  return [...versions, previous].slice(-SITE.limits.chat.answerVersions)
}
