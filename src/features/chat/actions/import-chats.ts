"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { PlainChat } from "../types"

const { importBatch, importMessageChars, renameLength } = SITE.limits.chat

// Lo que llega del navegador se valida: viene de un archivo de otra app.
const chatsSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(renameLength),
      createdAt: z.iso.datetime({ offset: true }),
      messages: z
        .array(
          z.object({
            role: z.enum(["user", "assistant"]),
            text: z.string().min(1).max(importMessageChars),
            createdAt: z.iso.datetime({ offset: true }),
            model: z.string().max(80).optional()
          })
        )
        .min(1)
    })
  )
  .min(1)
  .max(importBatch)

/**
 * Guarda una tanda de conversaciones traídas de ChatGPT o Claude (ya leídas
 * del archivo en el navegador). Devuelve cuántas se guardaron.
 */
export async function importChats(
  chats: PlainChat[]
): Promise<{ error?: string; imported?: number }> {
  const parsed = chatsSchema.safeParse(chats)
  if (!parsed.success)
    return { error: "El archivo trae datos que no reconocemos." }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const rows = parsed.data.map((chat) => ({
    chat: {
      id: crypto.randomUUID(),
      title: chat.title,
      created_at: chat.createdAt,
      updated_at: chat.messages.at(-1)?.createdAt ?? chat.createdAt
    },
    messages: chat.messages
  }))

  const { error: chatsError } = await supabase
    .from("chats")
    .insert(rows.map((row) => row.chat))
  if (chatsError) return { error: "No pudimos guardar las conversaciones." }

  const { error: messagesError } = await supabase.from("messages").insert(
    rows.flatMap(({ chat, messages }) =>
      messages.map((message) => ({
        id: crypto.randomUUID(),
        chat_id: chat.id,
        role: message.role,
        parts: [{ type: "text", text: message.text }],
        metadata: message.model ? { model: message.model } : null,
        created_at: message.createdAt
      }))
    )
  )
  if (messagesError) {
    // Sin sus mensajes no sirven: se quitan para no dejar chats vacíos.
    await supabase
      .from("chats")
      .delete()
      .in(
        "id",
        rows.map((row) => row.chat.id)
      )
    return { error: "No pudimos guardar los mensajes." }
  }

  revalidatePath(SITE.routes.chat, "layout")
  return { imported: rows.length }
}
