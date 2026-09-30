"use server"

import { createClient } from "@/libs/supabase/server"
import { shareableParts } from "../libs/share"
import type { ChatMessage, SharedChat } from "../types"

// El formato de un id de enlace (uuid).
const SHARE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Lo que devuelve la función `get_shared_chat` de la base de datos. */
interface SharedRow {
  title: string
  updated_at: string
  messages: {
    id: string
    role: ChatMessage["role"]
    parts: ChatMessage["parts"]
    model: string | null
    created_at: string
  }[]
}

/**
 * Una conversación compartida, o `null` si el enlace no existe o se cortó.
 * Sin sesión a propósito: la lee cualquiera con el enlace (la base de datos
 * solo entrega la de ese enlace).
 */
export async function getSharedChat(
  shareId: string
): Promise<SharedChat | null> {
  if (!SHARE_ID.test(shareId)) return null

  const supabase = await createClient()
  const { data } = await supabase.rpc("get_shared_chat", {
    p_share_id: shareId
  })
  if (!data) return null

  const row = data as unknown as SharedRow
  return {
    title: row.title,
    updatedAt: row.updated_at,
    messages: row.messages.map((message) => ({
      id: message.id,
      role: message.role,
      parts: shareableParts(message.parts),
      metadata: {
        model: message.model ?? undefined,
        createdAt: message.created_at
      }
    }))
  }
}
