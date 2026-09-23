"use server"

import { getSession } from "@/libs/supabase/session"

/** Crea una conversación. `false` si no se pudo (p. ej. el id es de otra persona). */
export async function createChat(id: string, title: string): Promise<boolean> {
  const { supabase, user } = await getSession()
  if (!user) return false

  const { error } = await supabase.from("chats").insert({ id, title })
  return !error
}
