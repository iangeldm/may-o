"use server"

import { getSession } from "@/libs/supabase/session"

/** Al regenerar: borra la última respuesta, si el último mensaje es de la IA. */
export async function deleteLastAnswer(chatId: string): Promise<void> {
  const { supabase, user } = await getSession()
  if (!user) return

  const { data: last } = await supabase
    .from("messages")
    .select("id, role")
    .eq("chat_id", chatId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (last?.role === "assistant") {
    await supabase.from("messages").delete().eq("id", last.id)
  }
}
