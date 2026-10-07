"use server"

import { messageText } from "@/libs/ai/messages"
import { getSession } from "@/libs/supabase/session"
import type { ChatMessage, PlainChat } from "../types"

// La base de datos entrega hasta 1000 filas por consulta: se piden por páginas.
const PAGE = 1000

/** Todas tus conversaciones en texto (sin adjuntos ni herramientas), para descargar. */
export async function exportChats(): Promise<PlainChat[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  async function page<T>(
    query: (from: number, to: number) => PromiseLike<{ data: T[] | null }>
  ) {
    const rows: T[] = []
    for (let from = 0; ; from += PAGE) {
      const { data } = await query(from, from + PAGE - 1)
      rows.push(...(data ?? []))
      if (!data || data.length < PAGE) return rows
    }
  }

  const [chats, messages] = await Promise.all([
    page((from, to) =>
      supabase
        .from("chats")
        .select("id, title, created_at, project:projects(name)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .range(from, to)
    ),
    page((from, to) =>
      supabase
        .from("messages")
        .select("chat_id, role, parts, metadata, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .range(from, to)
    )
  ])

  return chats.map((chat) => ({
    title: chat.title,
    createdAt: chat.created_at,
    project: chat.project?.name ?? null,
    messages: messages
      .filter((message) => message.chat_id === chat.id)
      .map((message) => ({
        role: message.role as PlainChat["messages"][number]["role"],
        text: messageText({
          id: "",
          role: message.role as ChatMessage["role"],
          parts: message.parts as ChatMessage["parts"]
        }),
        createdAt: message.created_at,
        model: (message.metadata as ChatMessage["metadata"])?.model
      }))
      .filter((message) => message.text.trim() !== "")
  }))
}
